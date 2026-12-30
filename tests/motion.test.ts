import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KPackSchema, TaxonomySchema, type Card } from '../src/content/schema';
import { buildResolvedTreeIndex } from '../src/content/tree';
import { createMotionTheme, loopT, type LabelMode } from '../src/motion/kit';
import { resolveMotionScene } from '../src/motion/registry';
import { RecordingContext } from './helpers/recordingCanvas';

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

const SAMPLE_TS = [0, 0.25, 0.5, 0.75, 1];
const THEMES: Array<'dark' | 'light'> = ['dark', 'light'];
const LABEL_MODES: LabelMode[] = ['zh', 'en'];
const CJK_RE = /[\u4e00-\u9fff]/;

function renderRecorded(
  card: Card,
  t: number,
  mode: 'dark' | 'light',
  labels: LabelMode,
  opts: { rawT?: boolean; hideTitle?: boolean } = {}
): RecordingContext {
  const rec = new RecordingContext();
  const scene = resolveMotionScene(card.motion.kind, card.motion.scene);
  if (!scene) {
    throw new Error(`Missing motion scene ${card.motion.kind}:${card.motion.scene} for ${card.id}`);
  }
  const accent = tree.cardNodeById.get(card.id)?.color ?? '#3DDC97';
  scene({
    ctx: rec.asCanvas2D(),
    width: 560,
    height: 350,
    t: opts.rawT ? t : loopT(t),
    theme: createMotionTheme(mode, accent),
    labels,
    params: card.motion.params,
    hideTitle: opts.hideTitle,
  });
  return rec;
}

describe('Motion engine — all 180 cards deterministic & bilingual verification', () => {
  it('renders all 180 cards across 5 timestamps, 2 themes, and 2 languages with zero NaN/Infinity or errors', () => {
    expect(allCards).toHaveLength(180);

    for (const card of allCards) {
      for (const theme of THEMES) {
        for (const labels of LABEL_MODES) {
          for (const t of SAMPLE_TS) {
            const rec = renderRecorded(card, t, theme, labels);
            expect(
              rec.invalidNumbers,
              `NaN/Infinity detected in ${card.id} (t=${t}, theme=${theme}, labels=${labels})`
            ).toEqual([]);
            expect(
              rec.calls.length,
              `Empty draw calls in ${card.id} (t=${t}, theme=${theme}, labels=${labels})`
            ).toBeGreaterThan(5);
          }
        }
      }
    }
  });

  it('produces identical draw-call sequences at raw t = 0 and raw t = 1 AND visibly animates mid-loop', () => {
    for (const card of allCards) {
      const rec0 = renderRecorded(card, 0, 'dark', 'zh', { rawT: true });
      const rec1 = renderRecorded(card, 1, 'dark', 'zh', { rawT: true });
      const recMid = renderRecorded(card, 0.42, 'dark', 'zh', { rawT: true });
      expect(rec0.signature(), `Raw loop seam mismatch on ${card.id}`).toBe(rec1.signature());
      expect(rec0.signature(), `Scene ${card.id} appears static between t=0 and t=0.42`).not.toBe(
        recMid.signature()
      );
    }
  });

  it('emits ZERO Chinese characters on canvas across all 180 cards when rendered in English mode (labels="en")', () => {
    const checkTs = [0.1, 0.35, 0.65, 0.9];
    for (const card of allCards) {
      for (const sampleT of checkTs) {
        const rec = renderRecorded(card, sampleT, 'dark', 'en');
        const texts = rec.calls
          .filter((c) => c.op === 'fillText' || c.op === 'strokeText')
          .map((c) => String(c.args[0] ?? ''));
        for (const txt of texts) {
          expect(
            CJK_RE.test(txt),
            `English canvas mode leaked Chinese text "${txt}" in ${card.id} at t=${sampleT}`
          ).toBe(false);
        }
      }
    }
  });

  it('hides card term titles on canvas across loop phases when hideTitle=true for flashcard mode', () => {
    const checkTs = [0.15, 0.35, 0.65, 0.85];
    for (const card of allCards) {
      for (const sampleT of checkTs) {
        const rec = renderRecorded(card, sampleT, 'dark', 'zh', { hideTitle: true });
        const texts = rec.calls
          .filter((c) => c.op === 'fillText' || c.op === 'strokeText')
          .map((c) => String(c.args[0] ?? ''));
        const joined = texts.join(' | ').toUpperCase();
        expect(
          joined.includes(card.titleZh.toUpperCase()),
          `Flashcard hideTitle leaked titleZh "${card.titleZh}" in ${card.id} (t=${sampleT}): ${joined}`
        ).toBe(false);
        expect(
          joined.includes(card.titleEn.toUpperCase()),
          `Flashcard hideTitle leaked titleEn "${card.titleEn}" in ${card.id} (t=${sampleT}): ${joined}`
        ).toBe(false);
      }
    }
  });

  it('produces 180 mutually distinct draw-call sequences across all 180 cards', () => {
    const signatures = new Map<string, string>();
    for (const card of allCards) {
      const rec = renderRecorded(card, 0.35, 'dark', 'zh');
      const sig = rec.signature();
      const collision = signatures.get(sig);
      expect(
        collision,
        `Card ${card.id} produced identical draw sequence to ${collision}`
      ).toBeUndefined();
      signatures.set(sig, card.id);
    }
    expect(signatures.size).toBe(180);
  });

  it('verifies all 15 custom hero scenes are registered and used', () => {
    const heroCards = allCards.filter((c) => c.motion.kind === 'hero');
    expect(heroCards).toHaveLength(15);
    const heroNames = new Set(heroCards.map((c) => c.motion.scene));
    expect(heroNames.size).toBe(15);
  });
});
