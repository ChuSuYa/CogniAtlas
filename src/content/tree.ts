import { getCardTargetNodeId, type Card, type TaxonomyNode, type TaxonomyNodeKind } from './schema';

export interface ResolvedNode {
  id: string;
  parentId: string | null;
  rootId: string;
  depth: number;
  kind: TaxonomyNodeKind;
  number: string;
  code: string;
  nameZh: string;
  nameEn: string;
  shortZh: string;
  shortEn: string;
  taglineZh: string;
  taglineEn: string;
  color: string;
  geometryIndex: number;
  childIds: string[];
  pathIds: string[];
  directCardIds: string[];
  subtreeCardIds: string[];
}

export interface ConstellationStarItem {
  /** Unique ID in the current constellation (either taxonomy node ID or `card:<cardId>`) */
  id: string;
  entityKind: 'node' | 'card';
  /** Raw taxonomy node ID or card ID */
  targetId: string;
  nodeKind?: TaxonomyNodeKind;
  number: string;
  labelZh: string;
  labelEn: string;
  color: string;
  geometryIndex: number;
  populated: boolean;
  cardCount: number;
  masteredCount: number;
  childCount: number;
}

export interface ConstellationEdge {
  from: string;
  to: string;
  weight: number;
  kind: 'semantic' | 'structural';
}

export interface ConstellationView {
  parentNode: ResolvedNode | null;
  stars: ConstellationStarItem[];
  edges: ConstellationEdge[];
}

export interface ResolvedTreeIndex {
  rootNodes: ResolvedNode[];
  allNodes: ResolvedNode[];
  nodesById: Map<string, ResolvedNode>;
  cardNodeById: Map<string, ResolvedNode>;
  cardRootById: Map<string, ResolvedNode>;
  cardsByNodeSubtree: Map<string, Card[]>;
  cardsByNodeDirect: Map<string, Card[]>;
  maxDepth: number;
}

function hashStringToGeomIndex(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 20;
}

/**
 * Flattens an arbitrary-depth recursive TaxonomyNode forest into indexed ResolvedNodes
 * and attaches every card to its leaf node + propagates subtree card totals upward.
 */
export function buildResolvedTreeIndex(
  rootRawNodes: TaxonomyNode[],
  cards: Card[]
): ResolvedTreeIndex {
  const allNodes: ResolvedNode[] = [];
  const nodesById = new Map<string, ResolvedNode>();
  const rootNodes: ResolvedNode[] = [];
  let maxDepth = 0;

  const visit = (
    raw: TaxonomyNode,
    parentId: string | null,
    rootId: string | null,
    depth: number,
    inheritedColor: string,
    pathPrefix: string[],
    siblingIndex: number
  ): ResolvedNode => {
    const myRootId = rootId ?? raw.id;
    const color = raw.color ?? inheritedColor;
    const pathIds = [...pathPrefix, raw.id];
    const number = raw.number ?? String(siblingIndex + 1).padStart(2, '0');
    const code = raw.code ?? raw.id.slice(0, 3).toUpperCase();
    const geomIdx = raw.geometryIndex ?? hashStringToGeomIndex(raw.id);

    const node: ResolvedNode = {
      id: raw.id,
      parentId,
      rootId: myRootId,
      depth,
      kind: raw.kind,
      number,
      code,
      nameZh: raw.nameZh,
      nameEn: raw.nameEn,
      shortZh: raw.shortZh ?? raw.nameZh.slice(0, 2),
      shortEn: raw.shortEn ?? code,
      taglineZh: raw.taglineZh ?? raw.nameZh,
      taglineEn: raw.taglineEn ?? raw.nameEn,
      color,
      geometryIndex: geomIdx,
      childIds: [],
      pathIds,
      directCardIds: [],
      subtreeCardIds: [],
    };

    allNodes.push(node);
    nodesById.set(node.id, node);
    if (depth === 0) rootNodes.push(node);
    if (depth > maxDepth) maxDepth = depth;

    const children = raw.children ?? [];
    for (let i = 0; i < children.length; i++) {
      const child = visit(children[i], node.id, myRootId, depth + 1, color, pathIds, i);
      node.childIds.push(child.id);
    }

    return node;
  };

  for (let i = 0; i < rootRawNodes.length; i++) {
    visit(rootRawNodes[i], null, null, 0, rootRawNodes[i].color ?? '#3DDC97', [], i);
  }

  const cardNodeById = new Map<string, ResolvedNode>();
  const cardRootById = new Map<string, ResolvedNode>();
  const cardsByNodeDirect = new Map<string, Card[]>();
  const cardsByNodeSubtree = new Map<string, Card[]>();

  for (const n of allNodes) {
    cardsByNodeDirect.set(n.id, []);
    cardsByNodeSubtree.set(n.id, []);
  }

  for (const card of cards) {
    const preferredId = getCardTargetNodeId(card);
    const resolved =
      nodesById.get(preferredId) ??
      (card.topicId ? nodesById.get(card.topicId) : undefined) ??
      (card.subDomainId ? nodesById.get(card.subDomainId) : undefined) ??
      (card.domainId ? nodesById.get(card.domainId) : undefined) ??
      rootNodes[0];

    if (!resolved) continue;

    cardNodeById.set(card.id, resolved);
    const rootNode = nodesById.get(resolved.rootId) ?? resolved;
    cardRootById.set(card.id, rootNode);

    resolved.directCardIds.push(card.id);
    cardsByNodeDirect.get(resolved.id)?.push(card);

    // Propagate card upward along ancestor chain so every branch knows its full subtree cards
    for (const ancestorId of resolved.pathIds) {
      const anc = nodesById.get(ancestorId);
      if (anc) {
        anc.subtreeCardIds.push(card.id);
        cardsByNodeSubtree.get(ancestorId)?.push(card);
      }
    }
  }

  return {
    rootNodes,
    allNodes,
    nodesById,
    cardNodeById,
    cardRootById,
    cardsByNodeSubtree,
    cardsByNodeDirect,
    maxDepth,
  };
}

/**
 * Returns the full ancestor ResolvedNode trail [root, ..., targetNode].
 */
export function getNodeAncestors(
  nodeId: string | null,
  nodesById: Map<string, ResolvedNode>
): ResolvedNode[] {
  if (!nodeId) return [];
  const node = nodesById.get(nodeId);
  if (!node) return [];
  return node.pathIds
    .map((id) => nodesById.get(id))
    .filter((n): n is ResolvedNode => Boolean(n));
}

/**
 * Builds the active 3D Star-Sea Constellation (stars + semantic knowledge network edges)
 * for ANY arbitrary depth in the recursive tree:
 * - activeNodeId === null: shows the top-level Macro Discipline stars + cross-discipline semantic links
 * - activeNodeId has child taxonomy branches: shows child branch stars + cross-branch semantic links
 * - activeNodeId is a leaf topic/stack (or has direct cards alongside branches): shows fine-grained concept stars + card-to-card semantic links!
 */
export function buildConstellationView(
  activeNodeId: string | null,
  tree: ResolvedTreeIndex,
  cardsById: Map<string, Card>,
  mastery: Record<string, 'none' | 'familiar' | 'mastered'>
): ConstellationView {
  const parentNode = activeNodeId ? (tree.nodesById.get(activeNodeId) ?? null) : null;
  const stars: ConstellationStarItem[] = [];
  const cardToVisibleStarId = new Map<string, string>();

  if (!parentNode) {
    // Depth 0: Top-Level Macro Disciplines
    tree.rootNodes.forEach((node) => {
      const subCards = tree.cardsByNodeSubtree.get(node.id) ?? [];
      const masteredCount = subCards.filter((c) => mastery[c.id] === 'mastered').length;
      stars.push({
        id: node.id,
        entityKind: 'node',
        targetId: node.id,
        nodeKind: node.kind,
        number: node.number,
        labelZh: node.nameZh,
        labelEn: node.nameEn,
        color: node.color,
        geometryIndex: node.geometryIndex,
        populated: subCards.length > 0,
        cardCount: subCards.length,
        masteredCount,
        childCount: node.childIds.length,
      });
      for (const c of subCards) {
        cardToVisibleStarId.set(c.id, node.id);
      }
    });
  } else {
    // Child taxonomy nodes under activeNodeId
    const childNodes = parentNode.childIds
      .map((id) => tree.nodesById.get(id))
      .filter((n): n is ResolvedNode => Boolean(n));

    childNodes.forEach((child, idx) => {
      const subCards = tree.cardsByNodeSubtree.get(child.id) ?? [];
      const masteredCount = subCards.filter((c) => mastery[c.id] === 'mastered').length;
      stars.push({
        id: child.id,
        entityKind: 'node',
        targetId: child.id,
        nodeKind: child.kind,
        number: String(idx + 1).padStart(2, '0'),
        labelZh: child.nameZh,
        labelEn: child.nameEn,
        color: child.color,
        geometryIndex: child.geometryIndex,
        populated: subCards.length > 0,
        cardCount: subCards.length,
        masteredCount,
        childCount: child.childIds.length,
      });
      for (const c of subCards) {
        cardToVisibleStarId.set(c.id, child.id);
      }
    });

    // Direct concept cards sitting directly on activeNodeId (leaf stack / topic stars!)
    const directCards = tree.cardsByNodeDirect.get(parentNode.id) ?? [];
    directCards.forEach((card, idx) => {
      const starId = `card:${card.id}`;
      const isMastered = mastery[card.id] === 'mastered';
      stars.push({
        id: starId,
        entityKind: 'card',
        targetId: card.id,
        number: String(childNodes.length + idx + 1).padStart(2, '0'),
        labelZh: card.titleZh,
        labelEn: card.titleEn,
        color: parentNode.color,
        geometryIndex: hashStringToGeomIndex(card.id),
        populated: true,
        cardCount: 1,
        masteredCount: isMastered ? 1 : 0,
        childCount: 0,
      });
      cardToVisibleStarId.set(card.id, starId);
    });
  }

  // Compute semantic constellation network edges from real card.relatedIds
  const edgeWeights = new Map<string, { from: string; to: string; weight: number }>();
  for (const [cardId, starA] of cardToVisibleStarId.entries()) {
    const card = cardsById.get(cardId);
    if (!card) continue;
    for (const relId of card.relatedIds) {
      const starB = cardToVisibleStarId.get(relId);
      if (!starB || starA === starB) continue;
      const [u, v] = starA < starB ? [starA, starB] : [starB, starA];
      const key = `${u}::${v}`;
      const existing = edgeWeights.get(key);
      if (existing) {
        existing.weight += 1;
      } else {
        edgeWeights.set(key, { from: u, to: v, weight: 1 });
      }
    }
  }

  const edges: ConstellationEdge[] = Array.from(edgeWeights.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 28)
    .map((e) => ({
      from: e.from,
      to: e.to,
      weight: e.weight,
      kind: 'semantic',
    }));

  // Guarantee cohesive constellation connectivity: if any star has 0 semantic edges inside a leaf cluster,
  // weave a subtle structural constellation ring edge to its immediate neighbor so the star network feels unified.
  if (stars.length >= 2) {
    const degree = new Map<string, number>();
    for (const s of stars) degree.set(s.id, 0);
    for (const e of edges) {
      degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
      degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
    }
    for (let i = 0; i < stars.length; i++) {
      const cur = stars[i];
      if ((degree.get(cur.id) ?? 0) === 0) {
        const next = stars[(i + 1) % stars.length];
        edges.push({
          from: cur.id,
          to: next.id,
          weight: 1,
          kind: 'structural',
        });
        degree.set(cur.id, 1);
        degree.set(next.id, (degree.get(next.id) ?? 0) + 1);
      }
    }
  }

  return { parentNode, stars, edges };
}
