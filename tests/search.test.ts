import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KPackSchema, TaxonomySchema, type Card } from '../src/content/schema';
import { buildResolvedTreeIndex } from '../src/content/tree';
import {
  buildSearchIndex,
  buildTaxonomySearchIndex,
  enrichSearchIndexWithPinyin,
  groupSearchHitsByRoot,
  runOmniSearch,
  searchCards,
} from '../src/content/search';

const ROOT = path.resolve(process.cwd());
const taxonomy = TaxonomySchema.parse(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'taxonomy.json'), 'utf8'))
);

const packsDir = path.join(ROOT, 'content', 'packs');
const allCards: Card[] = fs
  .readdirSync(packsDir)
  .filter((f) => f.endsWith('.kpack.json'))
  .sort()
  .flatMap((file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf8'));
    return KPackSchema.parse(raw).cards;
  });

const tree = buildResolvedTreeIndex(taxonomy.nodes, allCards);
const index = await buildSearchIndex(allCards, tree);
const taxonomyIndex = buildTaxonomySearchIndex(tree);
await enrichSearchIndexWithPinyin(index, taxonomyIndex);

describe('Recursive Real-Time Omni-Search engine', () => {
  it('finds cards by Chinese title, English title, full Pinyin, and Pinyin initials', () => {
    const hits = searchCards(index, '滑动变焦');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].card.id).toBe('film-dolly-zoom');

    const raftHits = searchCards(index, 'raft');
    expect(raftHits[0]?.card.id).toBe('be-raft-consensus');

    const springHits = searchCards(index, '自动装配');
    expect(springHits[0]?.card.id).toBe('spring-boot-autoconfig');

    const fullHits = searchCards(index, 'shijianxunhuan');
    expect(fullHits.some((h) => h.card.id === 'fe-event-loop')).toBe(true);

    const initialsHits = searchCards(index, 'sjxh');
    expect(initialsHits.some((h) => h.card.id === 'fe-event-loop')).toBe(true);
  });

  it('supports deep recursive taxonomy search, ancestor star highlighting, and typo-tolerant matching', () => {
    const fuzzyHits = searchCards(index, 'kulesov');
    expect(fuzzyHits.some((h) => h.card.id === 'film-kuleshov-effect')).toBe(true);

    // Search "Spring" highlights entire ancestor chain cs -> cs-programming -> cs-lang-java -> cs-java-spring!
    const omni = runOmniSearch({
      query: 'Spring',
      cardIndex: index,
      taxonomyIndex,
      tree,
      locale: 'zh',
    });
    expect(omni.taxonomyHits.length).toBeGreaterThan(0);
    expect(omni.cardHits.length).toBeGreaterThanOrEqual(5);
    expect(omni.matchedStarIds.has('cs')).toBe(true);
    expect(omni.matchedStarIds.has('cs-programming')).toBe(true);
    expect(omni.matchedStarIds.has('cs-lang-java')).toBe(true);
    expect(omni.matchedStarIds.has('cs-java-spring')).toBe(true);
    expect(omni.elapsedMs).toBeLessThan(100);
  });

  it('finds cards by tags and analogy content, and groups hits by top-level macro discipline', () => {
    const tagHits = searchCards(index, '爱因斯坦环');
    expect(tagHits.some((h) => h.card.id === 'ph-gravitational-lensing')).toBe(true);

    const analogyHits = searchCards(index, '果昔');
    expect(analogyHits.some((h) => h.card.id === 'ph-fourier-transform')).toBe(true);

    const grouped = groupSearchHitsByRoot(searchCards(index, 'a', 80), tree);
    expect(grouped.length).toBeGreaterThan(1);
    for (const g of grouped) {
      expect(g.hits.every((h) => tree.cardRootById.get(h.card.id)?.id === g.node.id)).toBe(true);
    }
  });
});
