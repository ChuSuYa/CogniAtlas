import type { Card } from './schema';
import type { ResolvedNode, ResolvedTreeIndex } from './tree';
import type { Locale } from '../app/i18n';
import {
  getCardAnalogy,
  getCardDefinition,
  getCardIntuition,
  getCardTags,
  getCardTitle,
  getNodeName,
} from '../app/i18n';

export interface IndexedCard {
  card: Card;
  leafNode: ResolvedNode | null;
  rootNode: ResolvedNode | null;
  pathIds: string[];
  titleZhLower: string;
  titleEnLower: string;
  pinyinFull: string;
  pinyinInitials: string;
  pinyinReady: boolean;
  tagsText: string;
  taxonomyText: string;
  analogyText: string;
  intuitionText: string;
  definitionText: string;
  useCasesText: string;
}

export interface IndexedTaxonomyNode {
  id: string;
  node: ResolvedNode;
  rootNode: ResolvedNode;
  cardCount: number;
  nameZhLower: string;
  nameEnLower: string;
  pathZhLower: string;
  pathEnLower: string;
  taglineLower: string;
  pinyinFull: string;
  pinyinInitials: string;
  pinyinReady: boolean;
}

export type MatchField =
  | 'title'
  | 'pinyin'
  | 'taxonomy'
  | 'tag'
  | 'analogy'
  | 'body'
  | 'fuzzy';

export interface SearchHit {
  card: Card;
  score: number;
  matchedField: MatchField;
  snippet?: string;
}

export interface TaxonomySearchHit {
  item: IndexedTaxonomyNode;
  score: number;
  matchedField: 'title' | 'pinyin' | 'taxonomy' | 'body' | 'fuzzy';
}

export interface OmniSearchResult {
  query: string;
  taxonomyHits: TaxonomySearchHit[];
  cardHits: SearchHit[];
  /** Every matched node ID + all its ancestors along pathIds + matched `card:<id>` star IDs for live 3D highlight at ANY depth! */
  matchedStarIds: Set<string>;
  /** Number of distinct matched top-level root disciplines */
  matchedRootIds: Set<string>;
  topNodeId: string | null;
  elapsedMs: number;
}

export interface GroupedSearchResult {
  node: ResolvedNode;
  hits: SearchHit[];
}

type PinyinFn = (
  text: string,
  options?: {
    toneType?: 'none' | 'symbol' | 'num';
    type?: 'string' | 'array';
    pattern?: 'pinyin' | 'first' | 'initial' | 'final' | 'num';
    nonZh?: 'spaced' | 'consecutive' | 'removed';
  }
) => string[];

let cachedPinyinFn: PinyinFn | null = null;

async function loadPinyinFn(): Promise<PinyinFn | null> {
  if (cachedPinyinFn) return cachedPinyinFn;
  try {
    const mod = await import('pinyin-pro');
    cachedPinyinFn = mod.pinyin as unknown as PinyinFn;
    return cachedPinyinFn;
  } catch {
    return null;
  }
}

function toPinyinKey(pinyinFn: PinyinFn, text: string): { full: string; initials: string } {
  try {
    const fullArr = pinyinFn(text, { toneType: 'none', type: 'array', nonZh: 'consecutive' });
    const full = fullArr.join('').toLowerCase().replace(/\s+/g, '');
    const initialsArr = pinyinFn(text, {
      pattern: 'first',
      toneType: 'none',
      type: 'array',
      nonZh: 'consecutive',
    });
    const initials = initialsArr
      .map((s) => (s.length > 0 ? s[0] : ''))
      .join('')
      .toLowerCase();
    return { full, initials };
  } catch {
    return { full: text.toLowerCase(), initials: '' };
  }
}

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function fuzzyMatchesWord(queryToken: string, candidateText: string): boolean {
  if (queryToken.length < 4 || !/^[a-z0-9-]+$/.test(queryToken)) return false;
  const maxDist = queryToken.length >= 7 ? 2 : 1;
  const words = candidateText.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  for (const w of words) {
    if (boundedEditDistance(queryToken, w, maxDist) <= maxDist) {
      return true;
    }
  }
  return false;
}

function isOrderedSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 2 || needle.length > haystack.length) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) ni++;
  }
  return ni === needle.length;
}

/**
 * Builds immediate recursive-path-aware search index for all cards.
 */
export function buildBasicSearchIndex(
  cards: Card[],
  tree?: ResolvedTreeIndex
): IndexedCard[] {
  return cards.map((card) => {
    const leafNode = tree?.cardNodeById.get(card.id) ?? null;
    const rootNode = tree?.cardRootById.get(card.id) ?? null;
    const pathIds = leafNode?.pathIds ?? [];

    const taxonomyPieces: string[] = [];
    if (tree && leafNode) {
      for (const pid of leafNode.pathIds) {
        const n = tree.nodesById.get(pid);
        if (n) {
          taxonomyPieces.push(n.nameZh, n.nameEn, n.code);
        }
      }
    }

    const allTags = [...card.tags, ...(card.tagsEn ?? [])];
    const analogyParts = [
      card.analogy.audience,
      card.analogy.content,
      card.analogyEn?.audience ?? '',
      card.analogyEn?.content ?? '',
    ];
    const useCaseParts = [...card.useCases, ...(card.useCasesEn ?? [])];

    return {
      card,
      leafNode,
      rootNode,
      pathIds,
      titleZhLower: card.titleZh.toLowerCase(),
      titleEnLower: card.titleEn.toLowerCase(),
      pinyinFull: '',
      pinyinInitials: '',
      pinyinReady: false,
      tagsText: allTags.join(' ').toLowerCase(),
      taxonomyText: taxonomyPieces.join(' ').toLowerCase(),
      analogyText: analogyParts.join(' ').toLowerCase(),
      intuitionText: `${card.intuition} ${card.intuitionEn ?? ''}`.toLowerCase(),
      definitionText: `${card.definition} ${card.definitionEn ?? ''}`.toLowerCase(),
      useCasesText: useCaseParts.join(' ').toLowerCase(),
    };
  });
}

/**
 * Indexes EVERY node across ALL arbitrary depths (0, 1, 2, 3, 4, 5+) of the recursive knowledge tree!
 */
export function buildTaxonomySearchIndex(tree: ResolvedTreeIndex): IndexedTaxonomyNode[] {
  const out: IndexedTaxonomyNode[] = [];
  for (const node of tree.allNodes) {
    const rootNode = tree.nodesById.get(node.rootId) ?? node;
    const pathZhParts: string[] = [];
    const pathEnParts: string[] = [];
    for (const pid of node.pathIds) {
      const anc = tree.nodesById.get(pid);
      if (anc) {
        pathZhParts.push(anc.nameZh);
        pathEnParts.push(anc.nameEn);
      }
    }

    out.push({
      id: `node:${node.id}`,
      node,
      rootNode,
      cardCount: node.subtreeCardIds.length,
      nameZhLower: node.nameZh.toLowerCase(),
      nameEnLower: `${node.nameEn} ${node.code}`.toLowerCase(),
      pathZhLower: pathZhParts.join(' ').toLowerCase(),
      pathEnLower: pathEnParts.join(' ').toLowerCase(),
      taglineLower: `${node.taglineZh} ${node.taglineEn}`.toLowerCase(),
      pinyinFull: '',
      pinyinInitials: '',
      pinyinReady: false,
    });
  }
  return out;
}

export async function enrichSearchIndexWithPinyin(
  index: IndexedCard[],
  taxonomyIndex?: IndexedTaxonomyNode[]
): Promise<boolean> {
  const cardsDone = index.every((item) => item.pinyinReady);
  const taxDone = !taxonomyIndex || taxonomyIndex.every((item) => item.pinyinReady);
  if (cardsDone && taxDone) return false;

  const pinyinFn = await loadPinyinFn();
  if (!pinyinFn) return false;

  let updated = false;
  for (const item of index) {
    if (item.pinyinReady) continue;
    const { full, initials } = toPinyinKey(pinyinFn, item.card.titleZh);
    item.pinyinFull = full;
    item.pinyinInitials = initials;
    item.pinyinReady = true;
    updated = true;
  }

  if (taxonomyIndex) {
    for (const item of taxonomyIndex) {
      if (item.pinyinReady) continue;
      const { full, initials } = toPinyinKey(pinyinFn, item.node.nameZh);
      item.pinyinFull = full;
      item.pinyinInitials = initials;
      item.pinyinReady = true;
      updated = true;
    }
  }

  return updated;
}

export async function buildSearchIndex(
  cards: Card[],
  tree?: ResolvedTreeIndex
): Promise<IndexedCard[]> {
  const idx = buildBasicSearchIndex(cards, tree);
  await enrichSearchIndexWithPinyin(idx);
  return idx;
}

function extractContextSnippet(text: string, tokens: string[], maxLen = 96): string {
  const lower = text.toLowerCase();
  let matchPos = -1;
  for (const tok of tokens) {
    const idx = lower.indexOf(tok);
    if (idx !== -1 && (matchPos === -1 || idx < matchPos)) {
      matchPos = idx;
    }
  }
  if (matchPos === -1) {
    return text.length > maxLen ? `${text.slice(0, maxLen).trim()}…` : text;
  }
  const start = Math.max(0, matchPos - 24);
  const end = Math.min(text.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

function buildLocalizedSnippet(
  item: IndexedCard,
  matchedField: MatchField,
  tokens: string[],
  locale: Locale,
  nodesById?: Map<string, ResolvedNode>
): string {
  const intuition = getCardIntuition(item.card, locale);
  if (matchedField === 'title' || matchedField === 'pinyin' || matchedField === 'fuzzy') {
    return intuition;
  }
  if (matchedField === 'taxonomy' && nodesById && item.leafNode) {
    return item.leafNode.pathIds
      .map((id) => nodesById.get(id))
      .filter((n): n is ResolvedNode => Boolean(n))
      .map((n) => getNodeName(n, locale))
      .join(' › ');
  }
  if (matchedField === 'tag') {
    const tags = getCardTags(item.card, locale);
    return `${tags.map((t) => `#${t}`).join('  ')} — ${intuition}`;
  }
  if (matchedField === 'analogy') {
    const analogy = getCardAnalogy(item.card, locale);
    return extractContextSnippet(analogy.content, tokens, 108);
  }
  const def = getCardDefinition(item.card, locale);
  if (tokens.some((tok) => def.toLowerCase().includes(tok))) {
    return extractContextSnippet(def, tokens, 108);
  }
  return intuition;
}

function scoreSingleTokenOnCard(
  item: IndexedCard,
  tok: string
): { score: number; field: MatchField } {
  const compact = tok.replace(/\s+/g, '');

  if (item.titleZhLower === tok || item.titleEnLower === tok) {
    return { score: 130, field: 'title' };
  }
  if (item.titleZhLower.startsWith(tok) || item.titleEnLower.startsWith(tok)) {
    return { score: 108, field: 'title' };
  }
  if (item.titleZhLower.includes(tok) || item.titleEnLower.includes(tok)) {
    return { score: 92, field: 'title' };
  }
  if (
    compact.length > 0 &&
    (item.pinyinInitials.includes(compact) || item.pinyinFull.includes(compact))
  ) {
    const starts =
      item.pinyinInitials.startsWith(compact) || item.pinyinFull.startsWith(compact);
    return { score: starts ? 86 : 74, field: 'pinyin' };
  }
  if (item.tagsText.includes(tok)) {
    return { score: 66, field: 'tag' };
  }
  if (item.taxonomyText.includes(tok)) {
    return { score: 58, field: 'taxonomy' };
  }
  if (item.analogyText.includes(tok)) {
    return { score: 50, field: 'analogy' };
  }
  if (
    item.intuitionText.includes(tok) ||
    item.definitionText.includes(tok) ||
    item.useCasesText.includes(tok)
  ) {
    return { score: 36, field: 'body' };
  }
  if (
    fuzzyMatchesWord(tok, item.titleEnLower) ||
    fuzzyMatchesWord(tok, item.tagsText) ||
    (compact.length >= 3 && isOrderedSubsequence(compact, item.titleZhLower))
  ) {
    return { score: 26, field: 'fuzzy' };
  }

  return { score: 0, field: 'body' };
}

export function searchCards(
  index: IndexedCard[],
  rawQuery: string,
  limit = 30,
  opts?: {
    locale?: Locale;
    difficulty?: Card['difficulty'] | 'all';
    nodesById?: Map<string, ResolvedNode>;
  }
): SearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  const locale = opts?.locale ?? 'zh';
  const diffFilter = opts?.difficulty ?? 'all';

  if (!q) {
    const filtered =
      diffFilter === 'all' ? index : index.filter((item) => item.card.difficulty === diffFilter);
    return filtered.slice(0, limit).map((item) => ({
      card: item.card,
      score: 1,
      matchedField: 'title',
      snippet: getCardIntuition(item.card, locale),
    }));
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const item of index) {
    if (diffFilter !== 'all' && item.card.difficulty !== diffFilter) continue;

    let totalScore = 0;
    let bestField: MatchField = 'body';
    let bestTokenScore = -1;
    let allMatched = true;

    for (const tok of tokens) {
      const res = scoreSingleTokenOnCard(item, tok);
      if (res.score === 0) {
        allMatched = false;
        break;
      }
      totalScore += res.score;
      if (res.score > bestTokenScore) {
        bestTokenScore = res.score;
        bestField = res.field;
      }
    }

    if (!allMatched) continue;

    if (tokens.length > 1 && (item.titleZhLower.includes(q) || item.titleEnLower.includes(q))) {
      totalScore += 35;
      bestField = 'title';
    }

    const avgScore = Math.round(totalScore / tokens.length);
    const snippet = buildLocalizedSnippet(item, bestField, tokens, locale, opts?.nodesById);

    hits.push({
      card: item.card,
      score: avgScore,
      matchedField: bestField,
      snippet,
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return getCardTitle(a.card, locale).localeCompare(getCardTitle(b.card, locale));
  });
  return hits.slice(0, limit);
}

/**
 * Searches recursive taxonomy nodes across ALL arbitrary depths (domain -> branch -> ecosystem -> stack -> topic).
 */
export function searchTaxonomyNodes(
  items: IndexedTaxonomyNode[],
  rawQuery: string,
  limit = 10
): TaxonomySearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const compact = q.replace(/\s+/g, '');
  const hits: TaxonomySearchHit[] = [];

  for (const item of items) {
    let score = 0;
    let matchedField: TaxonomySearchHit['matchedField'] = 'taxonomy';

    let allHit = true;
    for (const tok of tokens) {
      const cTok = tok.replace(/\s+/g, '');
      if (item.nameZhLower === tok || item.nameEnLower === tok) {
        score += 135;
        matchedField = 'title';
      } else if (item.nameZhLower.startsWith(tok) || item.nameEnLower.startsWith(tok)) {
        score += 112;
        matchedField = 'title';
      } else if (item.nameZhLower.includes(tok) || item.nameEnLower.includes(tok)) {
        score += 94;
        matchedField = 'title';
      } else if (
        cTok.length > 0 &&
        (item.pinyinInitials.includes(cTok) || item.pinyinFull.includes(cTok))
      ) {
        score += 82;
        matchedField = 'pinyin';
      } else if (item.pathZhLower.includes(tok) || item.pathEnLower.includes(tok)) {
        score += 60;
        matchedField = 'taxonomy';
      } else if (item.taglineLower.includes(tok)) {
        score += 44;
        matchedField = 'body';
      } else if (
        fuzzyMatchesWord(tok, item.nameEnLower) ||
        (compact.length >= 2 && isOrderedSubsequence(cTok, item.nameZhLower))
      ) {
        score += 28;
        matchedField = 'fuzzy';
      } else {
        allHit = false;
        break;
      }
    }

    if (!allHit || score <= 0) continue;

    // Slight boost for higher-level branches/stacks when equally relevant
    const depthBoost = Math.max(0, 6 - item.node.depth);
    hits.push({
      item,
      score: Math.round(score / tokens.length) + depthBoost,
      matchedField,
    });
  }

  hits.sort((a, b) => b.score - a.score || a.item.node.depth - b.item.node.depth);
  return hits.slice(0, limit);
}

/**
 * Unified real-time Omni-Search returning recursive taxonomy hits, concept cards,
 * and live star IDs across EVERY depth of the 3D Star-Sea Constellation Network!
 */
export function runOmniSearch(opts: {
  query: string;
  cardIndex: IndexedCard[];
  taxonomyIndex: IndexedTaxonomyNode[];
  tree: ResolvedTreeIndex;
  locale: Locale;
  scope?: 'all' | 'taxonomy' | 'cards';
  difficulty?: Card['difficulty'] | 'all';
  taxonomyLimit?: number;
  cardLimit?: number;
}): OmniSearchResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const scope = opts.scope ?? 'all';
  const q = opts.query.trim();

  const taxonomyHits =
    scope === 'cards' || !q
      ? []
      : searchTaxonomyNodes(opts.taxonomyIndex, q, opts.taxonomyLimit ?? 10);

  const cardHits =
    scope === 'taxonomy'
      ? []
      : searchCards(opts.cardIndex, q, opts.cardLimit ?? 28, {
          locale: opts.locale,
          difficulty: opts.difficulty ?? 'all',
          nodesById: opts.tree.nodesById,
        });

  const matchedStarIds = new Set<string>();
  const matchedRootIds = new Set<string>();
  let topNodeId: string | null = null;

  if (q.length > 0) {
    for (const th of taxonomyHits) {
      for (const pid of th.item.node.pathIds) {
        matchedStarIds.add(pid);
      }
      matchedRootIds.add(th.item.node.rootId);
      if (!topNodeId) topNodeId = th.item.node.id;
    }
    for (const ch of cardHits) {
      matchedStarIds.add(`card:${ch.card.id}`);
      const leaf = opts.tree.cardNodeById.get(ch.card.id);
      if (leaf) {
        for (const pid of leaf.pathIds) {
          matchedStarIds.add(pid);
        }
        matchedRootIds.add(leaf.rootId);
        if (!topNodeId) topNodeId = leaf.id;
      }
    }
  }

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    query: q,
    taxonomyHits,
    cardHits,
    matchedStarIds,
    matchedRootIds,
    topNodeId,
    elapsedMs: Math.max(0.1, Number((end - start).toFixed(1))),
  };
}

export function groupSearchHitsByRoot(
  hits: SearchHit[],
  tree: ResolvedTreeIndex
): GroupedSearchResult[] {
  const grouped = new Map<string, SearchHit[]>();

  for (const hit of hits) {
    const root = tree.cardRootById.get(hit.card.id);
    if (!root) continue;
    const list = grouped.get(root.id) ?? [];
    list.push(hit);
    grouped.set(root.id, list);
  }

  const result: GroupedSearchResult[] = [];
  for (const root of tree.rootNodes) {
    const list = grouped.get(root.id);
    if (list && list.length > 0) {
      result.push({ node: root, hits: list });
    }
  }
  return result;
}
