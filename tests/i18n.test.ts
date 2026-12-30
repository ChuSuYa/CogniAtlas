import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../src/app/i18n';
import { KPackSchema, TaxonomySchema, type TaxonomyNode } from '../src/content/schema';

const ROOT = path.resolve(process.cwd());
const CJK_RE = /[\u4e00-\u9fff]/;

function collectStrings(obj: unknown, prefix = ''): Array<{ path: string; value: string }> {
  const out: Array<{ path: string; value: string }> = [];
  if (typeof obj === 'string') {
    out.push({ path: prefix, value: obj });
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => out.push(...collectStrings(v, `${prefix}[${i}]`)));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'flashcardBlindZh' || k === 'flashcardBlindEn') continue;
      out.push(...collectStrings(v, prefix ? `${prefix}.${k}` : k));
    }
  }
  return out;
}

function checkNodesEnPurity(nodes: TaxonomyNode[]): void {
  for (const n of nodes) {
    expect(CJK_RE.test(n.nameEn), `Node ${n.id} nameEn leaked CJK`).toBe(false);
    expect(CJK_RE.test(n.taglineEn ?? ''), `Node ${n.id} taglineEn leaked CJK`).toBe(false);
    expect(CJK_RE.test(n.shortEn ?? ''), `Node ${n.id} shortEn leaked CJK`).toBe(false);
    if (n.children) checkNodesEnPurity(n.children);
  }
}

describe('Global Chinese / English bilingual purity & font consistency', () => {
  it('ensures English UI dictionary contains ZERO Chinese characters', () => {
    const entries = collectStrings(TRANSLATIONS.en);
    expect(entries.length).toBeGreaterThan(80);
    for (const item of entries) {
      expect(
        CJK_RE.test(item.value),
        `English UI string at ${item.path} leaked Chinese: "${item.value}"`
      ).toBe(false);
    }
  });

  it('ensures Chinese UI dictionary has no stray English UI chrome labels', () => {
    const forbiddenChrome =
      /\b(OFFICIAL DOMAIN|INTUITION|DEFINITION|MECHANISM|PITFALLS|RELATED|REFERENCES|MY NOTES|RADAR|SPACED REPETITION|STARTING PRESET|KNOWLEDGE PACKS|CTRL\+K|CogniAtlas|Atlas of Everything)\b/i;
    const entries = collectStrings(TRANSLATIONS.zh);
    for (const item of entries) {
      expect(
        forbiddenChrome.test(item.value),
        `Chinese UI string at ${item.path} leaked English chrome: "${item.value}"`
      ).toBe(false);
    }
  });

  it('ensures all recursive taxonomy nodes and all 180 cards have pure English fields with zero CJK', () => {
    const taxonomy = TaxonomySchema.parse(
      JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'taxonomy.json'), 'utf8'))
    );
    checkNodesEnPurity(taxonomy.nodes);

    const packsDir = path.join(ROOT, 'content', 'packs');
    for (const file of fs.readdirSync(packsDir).filter((f) => f.endsWith('.kpack.json'))) {
      const pack = KPackSchema.parse(
        JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf8'))
      );
      expect(CJK_RE.test(pack.nameEn ?? ''), `${file} nameEn leaked CJK`).toBe(false);
      for (const c of pack.cards) {
        const enTexts = [
          c.titleEn,
          c.intuitionEn ?? '',
          c.definitionEn ?? '',
          c.namingEn ?? '',
          c.analogyEn?.audience ?? '',
          c.analogyEn?.content ?? '',
          ...(c.tagsEn ?? []),
          ...(c.useCasesEn ?? []),
          ...(c.pitfallsEn ?? []),
          ...(c.stepsEn ?? []).flatMap((s) => [s.title, s.body]),
          ...c.motion.phases.map((p) => p.labelEn),
        ];
        for (const txt of enTexts) {
          expect(
            CJK_RE.test(txt),
            `Card ${c.id} English field leaked Chinese: "${txt.slice(0, 60)}"`
          ).toBe(false);
        }
      }
    }
  });

  it('uses unified Roboto + Noto Sans SC standard font with zero Instrument Serif or JetBrains Mono references in CSS', () => {
    const tokensCss = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'tokens.css'), 'utf8');
    const globalCss = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'global.css'), 'utf8');
    const combined = `${tokensCss}\n${globalCss}`;
    expect(combined).toContain('Roboto');
    expect(combined).toContain('Noto Sans SC');
    expect(combined).not.toContain('Instrument Serif');
    expect(combined).not.toContain('JetBrains Mono');
    expect(combined).not.toContain('Inter Tight');
  });
});
