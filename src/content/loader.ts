import taxonomyRaw from '../../content/taxonomy.json';
import {
  KPackSchema,
  TaxonomySchema,
  validatePhaseRange,
  type Card,
  type KPack,
  type Taxonomy,
  type TaxonomyNode,
} from './schema';
import {
  buildResolvedTreeIndex,
  type ResolvedNode,
  type ResolvedTreeIndex,
} from './tree';
import {
  buildBasicSearchIndex,
  buildTaxonomySearchIndex,
  type IndexedCard,
  type IndexedTaxonomyNode,
} from './search';
import { readAllImportedPackFiles } from '../native/tauriBridge';

// Eagerly import all official built-in .kpack.json packs bundled by Vite
const builtInPackModules = import.meta.glob<KPack>('../../content/packs/*.kpack.json', {
  eager: true,
  import: 'default',
});

export interface ContentCatalog {
  taxonomy: Taxonomy;
  tree: ResolvedTreeIndex;
  /** Depth-0 top-level macro discipline stars */
  rootNodes: ResolvedNode[];
  /** Every taxonomy node at every arbitrary depth (0, 1, 2, 3, 4, ...) */
  allNodes: ResolvedNode[];
  nodesById: Map<string, ResolvedNode>;
  cardsByNodeSubtree: Map<string, Card[]>;
  cardsByNodeDirect: Map<string, Card[]>;
  cardNodeById: Map<string, ResolvedNode>;
  cardRootById: Map<string, ResolvedNode>;
  officialPacks: KPack[];
  importedPacks: KPack[];
  cards: Card[];
  cardsById: Map<string, Card>;
  searchIndex: IndexedCard[];
  taxonomySearchIndex: IndexedTaxonomyNode[];
}

export function parseAndValidateKPack(
  raw: unknown
): { ok: true; pack: KPack } | { ok: false; error: string } {
  const parsed = KPackSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: `知识包格式校验失败：${issue?.path.join('.') || 'root'} — ${issue?.message}`,
    };
  }

  for (const card of parsed.data.cards) {
    const phaseErr = validatePhaseRange(card.motion.phases);
    if (phaseErr) {
      return { ok: false, error: `卡片 ${card.id} 动图阶段错误：${phaseErr}` };
    }
  }

  return { ok: true, pack: parsed.data };
}

let cachedCatalog: ContentCatalog | null = null;

function cloneTaxonomyNodes(nodes: TaxonomyNode[]): TaxonomyNode[] {
  return nodes.map((n) => ({
    ...n,
    children: n.children ? cloneTaxonomyNodes(n.children) : undefined,
  }));
}

export async function loadContentCatalog(
  enabledImportedPackIds?: Set<string>
): Promise<ContentCatalog> {
  const taxonomy = TaxonomySchema.parse(taxonomyRaw);

  const officialPacks: KPack[] = [];
  for (const [, mod] of Object.entries(builtInPackModules)) {
    const res = KPackSchema.safeParse(mod);
    if (res.success) {
      officialPacks.push(res.data);
    } else {
      console.error('[content/loader] Official pack schema error:', res.error.format());
    }
  }

  const importedPacks: KPack[] = [];
  if (typeof window !== 'undefined') {
    const files = await readAllImportedPackFiles();
    for (const file of files) {
      try {
        const json = JSON.parse(file.text);
        const res = parseAndValidateKPack(json);
        if (res.ok) {
          if (!enabledImportedPackIds || enabledImportedPackIds.has(res.pack.id)) {
            importedPacks.push(res.pack);
          }
        }
      } catch (err) {
        console.warn('[content/loader] Skipped invalid imported pack:', file.filename, err);
      }
    }
  }

  // Merge any extra recursive root nodes provided by imported packs
  const mergedRootNodes = cloneTaxonomyNodes(taxonomy.nodes);
  const existingRootIds = new Set(mergedRootNodes.map((n) => n.id));
  const cardsById = new Map<string, Card>();
  const allPacks = [...officialPacks, ...importedPacks];

  for (const pack of allPacks) {
    if (pack.nodes) {
      for (const extraNode of pack.nodes) {
        if (!existingRootIds.has(extraNode.id)) {
          mergedRootNodes.push(extraNode);
          existingRootIds.add(extraNode.id);
        }
      }
    }
    for (const card of pack.cards) {
      cardsById.set(card.id, card);
    }
  }

  const cards = Array.from(cardsById.values());
  const tree = buildResolvedTreeIndex(mergedRootNodes, cards);

  const searchIndex = buildBasicSearchIndex(cards, tree);
  const taxonomySearchIndex = buildTaxonomySearchIndex(tree);

  const catalog: ContentCatalog = {
    taxonomy,
    tree,
    rootNodes: tree.rootNodes,
    allNodes: tree.allNodes,
    nodesById: tree.nodesById,
    cardsByNodeSubtree: tree.cardsByNodeSubtree,
    cardsByNodeDirect: tree.cardsByNodeDirect,
    cardNodeById: tree.cardNodeById,
    cardRootById: tree.cardRootById,
    officialPacks,
    importedPacks,
    cards,
    cardsById,
    searchIndex,
    taxonomySearchIndex,
  };
  cachedCatalog = catalog;
  return catalog;
}

export function getCachedCatalog(): ContentCatalog | null {
  return cachedCatalog;
}

export function getCardDisplayCode(
  catalog: ContentCatalog,
  card: Card
): { rootCode: string; cardIndexInNode: string } {
  const leafNode = catalog.cardNodeById.get(card.id);
  const rootNode = catalog.cardRootById.get(card.id);
  const list = leafNode ? (catalog.cardsByNodeSubtree.get(leafNode.id) ?? []) : [];
  const idx = list.findIndex((c) => c.id === card.id);
  return {
    rootCode: rootNode?.code ?? 'CA',
    cardIndexInNode: String(Math.max(1, idx + 1)).padStart(2, '0'),
  };
}
