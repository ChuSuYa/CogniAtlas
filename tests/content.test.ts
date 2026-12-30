import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getCardTargetNodeId,
  KPackSchema,
  TaxonomySchema,
  validatePhaseRange,
  type Card,
  type KPack,
} from '../src/content/schema';
import { buildConstellationView, buildResolvedTreeIndex } from '../src/content/tree';

const ROOT = path.resolve(process.cwd());
const TAXONOMY_PATH = path.join(ROOT, 'content', 'taxonomy.json');
const PACKS_DIR = path.join(ROOT, 'content', 'packs');

function loadAllOfficialContent() {
  const taxonomyRaw = JSON.parse(fs.readFileSync(TAXONOMY_PATH, 'utf8'));
  const taxonomy = TaxonomySchema.parse(taxonomyRaw);

  const packFiles = fs
    .readdirSync(PACKS_DIR)
    .filter((f) => f.endsWith('.kpack.json'))
    .sort();

  const packs: KPack[] = packFiles.map((file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf8'));
    return KPackSchema.parse(raw);
  });

  const cards: Card[] = packs.flatMap((p) => p.cards);
  const tree = buildResolvedTreeIndex(taxonomy.nodes, cards);
  return { taxonomy, packs, cards, tree };
}

describe('Recursive multi-level taxonomy & 24 official knowledge packs (180 cards)', () => {
  const { taxonomy, packs, cards, tree } = loadAllOfficialContent();

  it('defines 10 top-level macro disciplines, arbitrary depth >= 4, 24 official packs, and 180 bilingual cards', () => {
    expect(taxonomy.nodes).toHaveLength(10);
    expect(tree.maxDepth).toBeGreaterThanOrEqual(4);
    expect(packs).toHaveLength(24);
    expect(cards).toHaveLength(180);

    // Verify true CS deep nesting: CS -> Programming -> Java Ecosystem -> Spring & Spring Boot
    const springNode = tree.nodesById.get('cs-java-spring');
    expect(springNode).toBeDefined();
    expect(springNode!.pathIds).toEqual(['cs', 'cs-programming', 'cs-lang-java', 'cs-java-spring']);
    expect(springNode!.directCardIds.length).toBeGreaterThanOrEqual(6);
  });

  it('has globally unique card IDs, valid recursive node pointers, complete bilingual fields, and contiguous [0,1] motion phases', () => {
    const cardIds = new Set<string>();

    for (const card of cards) {
      expect(cardIds.has(card.id), `Duplicate card id ${card.id}`).toBe(false);
      cardIds.add(card.id);

      const targetId = getCardTargetNodeId(card);
      expect(tree.nodesById.has(targetId), `Missing node ${targetId} for ${card.id}`).toBe(true);

      expect(card.intuitionEn, `Missing intuitionEn in ${card.id}`).toBeTruthy();
      expect(card.definitionEn, `Missing definitionEn in ${card.id}`).toBeTruthy();
      expect(card.analogyEn, `Missing analogyEn in ${card.id}`).toBeDefined();
      expect(card.stepsEn?.length, `Missing stepsEn in ${card.id}`).toBeGreaterThanOrEqual(3);
      expect(card.tagsEn?.length, `Missing tagsEn in ${card.id}`).toBeGreaterThanOrEqual(2);
      expect(card.useCasesEn?.length, `Missing useCasesEn in ${card.id}`).toBeGreaterThanOrEqual(2);
      expect(card.pitfallsEn?.length, `Missing pitfallsEn in ${card.id}`).toBeGreaterThanOrEqual(1);

      const phaseErr = validatePhaseRange(card.motion.phases);
      expect(phaseErr, `Phase range error in ${card.id}`).toBeNull();

      const phaseIds = new Set(card.motion.phases.map((p) => p.id));
      for (const step of [...card.steps, ...(card.stepsEn ?? [])]) {
        expect(phaseIds.has(step.phaseId), `Step phaseId ${step.phaseId} in ${card.id}`).toBe(true);
      }

      expect(card.references.length, `References count in ${card.id}`).toBeGreaterThanOrEqual(2);
      for (const ref of card.references) {
        expect(ref.url.startsWith('http://') || ref.url.startsWith('https://')).toBe(true);
      }
    }
  });

  it('ensures all relatedIds point to existing cards, every leaf node has >= 1 card, and Constellation Network edges generate cleanly at every depth', () => {
    const cardsById = new Map(cards.map((c) => [c.id, c]));
    for (const card of cards) {
      for (const rel of card.relatedIds) {
        expect(rel, `Self-reference in ${card.id}`).not.toBe(card.id);
        expect(cardsById.has(rel), `Broken relatedId ${rel} in ${card.id}`).toBe(true);
      }
    }

    for (const node of tree.allNodes) {
      if (node.childIds.length === 0) {
        expect(
          node.directCardIds.length,
          `Leaf node ${node.id} must have >= 1 card`
        ).toBeGreaterThanOrEqual(1);
      }
    }

    // Verify Constellation Network views build stars + semantic edges at Depth 0, Depth 1, and Depth 3 leaf stacks
    const rootView = buildConstellationView(null, tree, cardsById, {});
    expect(rootView.stars).toHaveLength(10);
    expect(rootView.edges.length).toBeGreaterThan(5);

    const csView = buildConstellationView('cs', tree, cardsById, {});
    expect(csView.stars).toHaveLength(5);
    expect(csView.edges.length).toBeGreaterThan(2);

    const springView = buildConstellationView('cs-java-spring', tree, cardsById, {});
    expect(springView.stars.every((s) => s.entityKind === 'card')).toBe(true);
    expect(springView.stars.length).toBe(6);
    expect(springView.edges.length).toBeGreaterThan(3);
  });
});
