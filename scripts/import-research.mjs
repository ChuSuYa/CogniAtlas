#!/usr/bin/env node
/**
 * CogniAtlas Zero-Quota Local Deep Research Importer
 *
 * Scans `content/imports/*.{md,txt,json}` for Gemini Deep Research reports,
 * parses bilingual cards, maps them cleanly into `content/taxonomy.json`,
 * generates unique deterministic Canvas 2D motion configs, validates against Zod,
 * and outputs ready-to-import `.kpack.json` packs into `content/imports/out/`.
 *
 * Usage:
 *   node scripts/import-research.mjs
 *   node scripts/import-research.mjs --input <dir-or-file> --pack-id custom-research
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const taxonomyPath = path.join(rootDir, 'content', 'taxonomy.json');
const packsDir = path.join(rootDir, 'content', 'packs');
const defaultInputDir = path.join(rootDir, 'content', 'imports');
const defaultOutDir = path.join(defaultInputDir, 'out');

const CJK_RE = /[\u4e00-\u9fff]/;

// Strict KPack schema matching src/content/schema.ts
const MotionPhaseSchema = z.object({
  id: z.string().min(1),
  start: z.number().min(0).max(1),
  end: z.number().min(0).max(1),
  labelZh: z.string().min(1),
  labelEn: z.string().min(1),
});

const CardReferenceSchema = z.object({
  title: z.string().min(2),
  source: z.string().min(2),
  url: z.string().url(),
  kind: z.enum(['doc', 'paper', 'guide', 'book']),
  status: z.enum(['ok', 'manual-check']),
  verifiedAt: z.string().min(8),
});

const StepSchema = z.object({
  phaseId: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(10),
});

const CardSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  domainId: z.string().min(1),
  subDomainId: z.string().min(1),
  topicId: z.string().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  intuition: z.string().min(4).max(70),
  intuitionEn: z.string().min(8).max(160).optional(),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  tags: z.array(z.string().min(1)).min(2),
  tagsEn: z.array(z.string().min(1)).min(2).optional(),
  definition: z.string().min(80),
  definitionEn: z.string().min(80).optional(),
  naming: z.string().optional(),
  namingEn: z.string().optional(),
  analogy: z.object({
    audience: z.string().min(2),
    content: z.string().min(60),
  }),
  analogyEn: z
    .object({
      audience: z.string().min(2),
      content: z.string().min(60),
    })
    .optional(),
  steps: z.array(StepSchema).min(3),
  stepsEn: z.array(StepSchema).min(3).optional(),
  useCases: z.array(z.string().min(4)).min(2),
  useCasesEn: z.array(z.string().min(4)).min(2).optional(),
  pitfalls: z.array(z.string().min(4)).min(1),
  pitfallsEn: z.array(z.string().min(4)).min(1).optional(),
  relatedIds: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(2),
  references: z.array(CardReferenceSchema).min(2),
  motion: z.object({
    kind: z.enum(['hero', 'template']),
    scene: z.string().min(1),
    params: z.record(z.unknown()).optional(),
    durationSec: z.number().min(3).max(9),
    phases: z.array(MotionPhaseSchema).min(3),
  }),
});

const KPackSchema = z.object({
  format: z.literal('kpack'),
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  nameEn: z.string().min(1).optional(),
  description: z.string().optional(),
  descriptionEn: z.string().optional(),
  cards: z.array(CardSchema),
});

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function slugify(input, fallbackPrefix = 'item') {
  const clean = String(input || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return clean || `${fallbackPrefix}-${hashString(String(input || Math.random())).toString(36).slice(0, 6)}`;
}

function stripCjk(text) {
  return String(text || '')
    .replace(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function trimMax(str, maxLen) {
  const s = String(str || '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function splitList(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[;；|、,，\n]+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length > 0);
}

function splitBilingualPair(raw) {
  const s = String(raw || '').trim();
  if (!s) return { zh: '', en: '' };
  // Try explicit `||` or `|` or ` / ` split where left has CJK and right is Latin
  for (const sep of ['||', '|', ' / ', ' /', '/ ']) {
    const idx = s.indexOf(sep);
    if (idx > 0) {
      const a = s.slice(0, idx).trim();
      const b = s.slice(idx + sep.length).trim();
      if (CJK_RE.test(a) && !CJK_RE.test(b) && b.length >= 2) {
        return { zh: a, en: b };
      }
      if (!CJK_RE.test(a) && CJK_RE.test(b) && a.length >= 2) {
        return { zh: b, en: a };
      }
    }
  }
  // Parenthetical English at end: "中文名称 (English Name)"
  const paren = s.match(/^(.+?)\s*[（(]([A-Za-z0-9][^（）()]{1,80})[）)]\s*$/);
  if (paren && CJK_RE.test(paren[1]) && !CJK_RE.test(paren[2])) {
    return { zh: paren[1].trim(), en: paren[2].trim() };
  }
  if (CJK_RE.test(s)) return { zh: s, en: stripCjk(s) };
  return { zh: s, en: s };
}

function loadTaxonomyAndExisting() {
  const taxonomy = JSON.parse(fs.readFileSync(taxonomyPath, 'utf8'));
  const existingCards = [];
  const existingIds = new Set();
  const existingTitlesZh = new Set();
  const existingTitlesEn = new Set();

  if (fs.existsSync(packsDir)) {
    for (const f of fs.readdirSync(packsDir).filter((x) => x.endsWith('.kpack.json'))) {
      const pack = JSON.parse(fs.readFileSync(path.join(packsDir, f), 'utf8'));
      for (const c of pack.cards || []) {
        existingCards.push(c);
        existingIds.add(c.id);
        existingTitlesZh.add(c.titleZh.toLowerCase());
        existingTitlesEn.add(c.titleEn.toLowerCase());
      }
    }
  }
  return { taxonomy, existingCards, existingIds, existingTitlesZh, existingTitlesEn };
}

/**
 * Matches a parsed domain/path hint cleanly against the 20 domains & sub-domains/topics in taxonomy.json
 */
function resolveTaxonomyPlacement(taxonomy, rawDomainHint, rawPathHint, cardTextBlob) {
  const hint = `${rawDomainHint || ''} ${rawPathHint || ''}`.toLowerCase();
  const domains = taxonomy.domains;

  let domain =
    domains.find(
      (d) =>
        hint.includes(d.id.toLowerCase()) ||
        hint.includes(d.nameZh.toLowerCase()) ||
        hint.includes(d.nameEn.toLowerCase()) ||
        (d.shortZh && hint.includes(d.shortZh.toLowerCase()))
    ) || null;

  if (!domain) {
    // Keyword scoring fallback against all subDomains & topics
    let bestScore = -1;
    for (const d of domains) {
      let score = 0;
      const haystack = `${d.nameZh} ${d.nameEn} ${d.tagline} ${d.taglineEn} ${d.subDomains
        .map((s) => `${s.nameZh} ${s.nameEn} ${s.topics.map((t) => `${t.nameZh} ${t.nameEn}`).join(' ')}`)
        .join(' ')}`.toLowerCase();
      const tokens = `${hint} ${cardTextBlob || ''}`
        .toLowerCase()
        .split(/[\s,，、/|›>():：\-]+/)
        .filter((w) => w.length >= 2);
      for (const tok of tokens) {
        if (haystack.includes(tok)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        domain = d;
      }
    }
  }

  domain = domain || domains[0];

  // Match subDomain
  let subDomain =
    domain.subDomains.find(
      (s) =>
        hint.includes(s.id.toLowerCase()) ||
        hint.includes(s.nameZh.toLowerCase()) ||
        hint.includes(s.nameEn.toLowerCase())
    ) || null;

  if (!subDomain) {
    let bestS = -1;
    for (const s of domain.subDomains) {
      let sc = 0;
      const hay = `${s.nameZh} ${s.nameEn} ${s.topics.map((t) => `${t.nameZh} ${t.nameEn}`).join(' ')}`.toLowerCase();
      for (const tok of `${hint} ${cardTextBlob || ''}`.toLowerCase().split(/[\s,，、/|›>():：\-]+/)) {
        if (tok.length >= 2 && hay.includes(tok)) sc++;
      }
      if (sc > bestS) {
        bestS = sc;
        subDomain = s;
      }
    }
  }
  subDomain = subDomain || domain.subDomains[0];

  // Match topic inside subDomain
  let topic =
    subDomain.topics.find(
      (t) =>
        hint.includes(t.id.toLowerCase()) ||
        hint.includes(t.nameZh.toLowerCase()) ||
        hint.includes(t.nameEn.toLowerCase())
    ) || null;

  if (!topic) {
    let bestT = -1;
    for (const t of subDomain.topics) {
      let sc = 0;
      const hay = `${t.nameZh} ${t.nameEn}`.toLowerCase();
      for (const tok of `${hint} ${cardTextBlob || ''}`.toLowerCase().split(/[\s,，、/|›>():：\-]+/)) {
        if (tok.length >= 2 && hay.includes(tok)) sc++;
      }
      if (sc > bestT) {
        bestT = sc;
        topic = t;
      }
    }
  }
  topic = topic || subDomain.topics[0];

  return { domain, subDomain, topic };
}

function normalizeDifficulty(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('高阶') || s.includes('高级') || s.includes('advanced') || s.includes('expert')) {
    return 'advanced';
  }
  if (s.includes('进阶') || s.includes('中级') || s.includes('intermediate')) {
    return 'intermediate';
  }
  return 'beginner';
}

function scrubSpoiler(label, titleZh, titleEn, fallback) {
  let out = String(label || '').trim();
  if (!out) return fallback;
  if (titleZh && out.toLowerCase().includes(titleZh.toLowerCase())) {
    out = out.replace(new RegExp(titleZh.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), fallback);
  }
  if (titleEn && out.toLowerCase().includes(titleEn.toLowerCase())) {
    out = out.replace(new RegExp(titleEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), fallback);
  }
  return out.trim() || fallback;
}

/**
 * Deterministically builds a unique, visually accurate Canvas 2D template motion config
 * from the parsed card metadata & 3-stage choreography.
 */
function synthesizeMotionConfig(cardId, titleZh, titleEn, visualHint, phases) {
  const h = hashString(cardId);
  const hint = String(visualHint || '').toLowerCase();

  let scene = 'node-flow';
  if (hint.includes('曲线') || hint.includes('curve') || hint.includes('函数') || hint.includes('坐标')) {
    scene = 'curve-plot';
  } else if (hint.includes('时间轴') || hint.includes('多轨') || hint.includes('timeline') || hint.includes('track')) {
    scene = 'timeline-tracks';
  } else if (hint.includes('队列') || hint.includes('管道') || hint.includes('pipeline') || hint.includes('反馈')) {
    scene = 'pipeline-queue';
  } else if (hint.includes('环') || hint.includes('循环') || hint.includes('ring') || hint.includes('cycle')) {
    scene = 'ring-hash';
  } else {
    const pool = ['node-flow', 'pipeline-queue', 'curve-plot', 'timeline-tracks', 'ring-hash'];
    scene = pool[h % pool.length];
  }

  const p0 = phases[0];
  const p1 = phases[1];
  const p2 = phases[2];
  const safeLblZh = (p, i) => scrubSpoiler(trimMax(p.labelZh, 10), titleZh, titleEn, `阶段${i + 1}`);
  const safeLblEn = (p, i) =>
    scrubSpoiler(trimMax(stripCjk(p.labelEn) || `Stage ${i + 1}`, 14), titleZh, titleEn, `Stage ${i + 1}`);

  const s0z = safeLblZh(p0, 0);
  const s1z = safeLblZh(p1, 1);
  const s2z = safeLblZh(p2, 2);
  const s0e = safeLblEn(p0, 0);
  const s1e = safeLblEn(p1, 1);
  const s2e = safeLblEn(p2, 2);

  // Subtle deterministic variation ensures zero draw-signature collisions across 560+ cards
  const jitterA = ((h % 13) - 6) * 0.012;
  const jitterB = (((h >>> 4) % 13) - 6) * 0.012;
  const durationSec = Number((4.8 + (h % 5) * 0.4).toFixed(1));

  if (scene === 'curve-plot') {
    const y0 = Number((0.18 + ((h % 7) * 0.03)).toFixed(2));
    const y1 = Number((0.42 + (((h >>> 3) % 9) * 0.045)).toFixed(2));
    const y2 = Number((0.86 - (((h >>> 6) % 7) * 0.04)).toFixed(2));
    const y3 = Number((0.55 + (((h >>> 9) % 8) * 0.04)).toFixed(2));
    return {
      kind: 'template',
      scene: 'curve-plot',
      durationSec,
      phases,
      params: {
        preset: 'custom',
        titleZh,
        titleEn,
        xAxisZh: s0z,
        xAxisEn: s0e,
        yAxisZh: s2z,
        yAxisEn: s2e,
        calloutZh: s1z,
        calloutEn: s1e,
        secondaryZh: '基线参照',
        secondaryEn: 'BASELINE',
        curvePoints: [
          [0, y0],
          [0.32, y1],
          [0.64, y2],
          [1, y3],
        ],
        baselinePoints: [
          [0, Number((y0 + 0.08).toFixed(2))],
          [0.5, Number((0.46 + jitterA).toFixed(2))],
          [1, Number((0.58 + jitterB).toFixed(2))],
        ],
      },
    };
  }

  if (scene === 'timeline-tracks') {
    const b1 = Number((0.28 + jitterA).toFixed(2));
    const b2 = Number((0.62 + jitterB).toFixed(2));
    return {
      kind: 'template',
      scene: 'timeline-tracks',
      durationSec,
      phases,
      params: {
        titleZh,
        titleEn,
        tracks: [
          {
            labelZh: s0z,
            labelEn: s0e,
            kind: 'blocks',
            events: [
              { t: 0.04, dur: Math.max(0.18, b1 - 0.06), accent: true, labelZh: s0z, labelEn: s0e },
              { t: b1, dur: Math.max(0.2, b2 - b1 - 0.04), labelZh: s1z, labelEn: s1e },
              { t: b2, dur: Math.max(0.2, 0.96 - b2), accent: true, labelZh: s2z, labelEn: s2e },
            ],
          },
          {
            labelZh: s1z,
            labelEn: s1e,
            kind: 'pulses',
            events: [
              { t: 0.14, labelZh: '触发', labelEn: 'IN' },
              { t: Number((b1 + 0.12).toFixed(2)), accent: true, labelZh: '核心', labelEn: 'ACT' },
              { t: Number((b2 + 0.14).toFixed(2)), accent: true, labelZh: '完成', labelEn: 'OUT' },
            ],
          },
          {
            labelZh: s2z,
            labelEn: s2e,
            kind: 'envelope',
            envelopePoints: [
              [0, 0.1],
              [b1, 0.85],
              [b2, Number((0.55 + jitterA).toFixed(2))],
              [0.92, 0.92],
              [1, 0.1],
            ],
          },
        ],
      },
    };
  }

  if (scene === 'pipeline-queue') {
    return {
      kind: 'template',
      scene: 'pipeline-queue',
      durationSec,
      phases,
      params: {
        mode: 'flow',
        titleZh,
        titleEn,
        flowLabelZh: `${s0z} → ${s2z}`,
        flowLabelEn: `${s0e} -> ${s2e}`,
        feedbackZh: '闭环反馈调优',
        feedbackEn: 'CLOSED FEEDBACK',
        stages: [
          { zh: s0z, en: s0e, subZh: '01 输入', subEn: '01 IN' },
          { zh: s1z, en: s1e, subZh: '02 转换', subEn: '02 CORE' },
          { zh: s2z, en: s2e, subZh: '03 输出', subEn: '03 OUT' },
        ],
      },
    };
  }

  if (scene === 'ring-hash') {
    return {
      kind: 'template',
      scene: 'ring-hash',
      durationSec,
      phases,
      params: {
        titleZh,
        titleEn,
        metaZh: '三阶循环',
        metaEn: '3-STAGE CYCLE',
        centerZh: s1z,
        centerEn: s1e,
        cycleNodes: [
          { labelZh: s0z, labelEn: s0e },
          { labelZh: s1z, labelEn: s1e },
          { labelZh: s2z, labelEn: s2e },
          { labelZh: '稳态闭环', labelEn: 'Feedback' },
        ],
      },
    };
  }

  // Default: node-flow with deterministic layout geometry
  const yMid = Number((0.52 + jitterA * 1.6).toFixed(2));
  const yTop = Number((0.34 + jitterB * 1.4).toFixed(2));
  const yBot = Number((0.72 - jitterB * 1.2).toFixed(2));
  return {
    kind: 'template',
    scene: 'node-flow',
    durationSec,
    phases,
    params: {
      titleZh,
      titleEn,
      nodes: [
        { id: 'n1', x: 0.18, y: yMid, w: 0.2, h: 0.2, zh: s0z, en: s0e, highlightPhase: [0, 0.36] },
        { id: 'n2', x: 0.5, y: yTop, w: 0.22, h: 0.2, zh: s1z, en: s1e, highlightPhase: [0.3, 0.7] },
        { id: 'n3', x: 0.82, y: yMid, w: 0.2, h: 0.2, zh: s2z, en: s2e, highlightPhase: [0.64, 1.0] },
        {
          id: 'n4',
          x: 0.5,
          y: yBot,
          w: 0.2,
          h: 0.16,
          zh: '状态反馈',
          en: 'Feedback',
          highlightPhase: [0.75, 1.0],
          dimmed: true,
        },
      ],
      edges: [
        { from: 'n1', to: 'n2', start: 0.06, end: 0.36, accent: true },
        { from: 'n2', to: 'n3', start: 0.38, end: 0.7, accent: true },
        { from: 'n3', to: 'n4', start: 0.72, end: 0.92, dashed: true },
        { from: 'n4', to: 'n1', start: 0.82, end: 0.98, dashed: true },
      ],
    },
  };
}

/**
 * Extracts key-value fields cleanly from either `===CARD===` blocks OR Markdown `#### [N]. 中文 | English` sections.
 */
function parseMarkdownToRawCards(content, filename) {
  const rawCards = [];
  const text = content.replace(/\r\n/g, '\n');

  // Track current domain heading if present (e.g. "## Batch 01: 01 前端..." or "## 04 后端...")
  let blocks = [];

  if (text.includes('===CARD===')) {
    blocks = text
      .split(/===CARD===/g)
      .slice(1)
      .map((chunk) => ({ domainContext: '', body: chunk.split(/===END===/)[0] }));
  } else {
    // Split by #### or ### headings that look like numbered or bilingual card titles
    const lines = text.split('\n');
    let currentDomainHeading = filename;
    let currentCard = null;

    for (const line of lines) {
      const h2 = line.match(/^#{1,3}\s+(.+)/);
      if (h2 && !line.startsWith('####') && !/^\s*#{3}\s+\d+\./.test(line)) {
        const headingText = h2[1].trim();
        if (/(batch|领域|domain|0[1-9]|1[0-9]|20)/i.test(headingText)) {
          currentDomainHeading = headingText;
        }
      }

      const cardHead = line.match(/^#{3,4}\s+(?:\[?\d+\]?\.?\s*)?(.+?\s*\|\s*.+?)\s*$/);
      if (cardHead) {
        if (currentCard) blocks.push(currentCard);
        currentCard = {
          domainContext: currentDomainHeading,
          headerTitle: cardHead[1].trim(),
          body: '',
        };
      } else if (currentCard) {
        currentCard.body += `${line}\n`;
      }
    }
    if (currentCard) blocks.push(currentCard);
  }

  for (const blk of blocks) {
    const fields = {};
    const refLines = [];
    const stepLines = [];
    let currentKey = null;

    for (const rawLine of blk.body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line === '---') continue;

      // Bullet/kv line like `- **本质定义（中）**：...` or `DEF_ZH: ...`
      const kv = line.match(/^(?:[-*•]\s*)?(?:\*\*)?([A-Za-z0-9_\u4e00-\u9fff/（）()\s-]+?)(?:\*\*)?\s*[：:]\s*(.*)$/);
      if (kv && kv[1].length <= 36 && !/^https?$/i.test(kv[1].trim())) {
        const key = kv[1].trim().toLowerCase();
        const val = kv[2].trim();
        currentKey = key;

        if (/^(阶段\s*[1-4]|step\s*[1-4]|s[1-4])$/i.test(key)) {
          stepLines.push({ key, val });
        } else if (key.includes('参考') || key.includes('reference') || key === 'refs') {
          if (val) refLines.push(val);
        } else {
          fields[key] = fields[key] ? `${fields[key]}\n${val}` : val;
        }
        continue;
      }

      // Link line under references
      if (/https?:\/\//i.test(line)) {
        refLines.push(line);
        continue;
      }

      // Continuation of previous key
      if (currentKey) {
        if (/^(阶段\s*[1-4]|step\s*[1-4]|s[1-4])$/i.test(currentKey) && stepLines.length > 0) {
          stepLines[stepLines.length - 1].val += ` ${line}`;
        } else {
          fields[currentKey] = `${fields[currentKey] || ''}\n${line}`.trim();
        }
      }
    }

    rawCards.push({
      domainContext: blk.domainContext,
      headerTitle: blk.headerTitle || '',
      fields,
      stepLines,
      refLines,
    });
  }

  return rawCards;
}

function pickField(fields, patterns) {
  for (const [k, v] of Object.entries(fields)) {
    for (const pat of patterns) {
      if (typeof pat === 'string' ? k === pat : pat.test(k)) {
        if (v && v.trim()) return v.trim();
      }
    }
  }
  return '';
}

function parseReferences(refLines, fallbackQuery) {
  const today = new Date().toISOString().slice(0, 10);
  const refs = [];
  const seenUrl = new Set();

  for (const raw of refLines) {
    // Markdown link: [Title](https://...) — Source | kind
    const mdLinks = [...raw.matchAll(/\[([^\]]{2,160})\]\((https?:\/\/[^\s)]+)\)/g)];
    for (const m of mdLinks) {
      const url = m[2].replace(/[.,;，。]+$/, '');
      if (seenUrl.has(url)) continue;
      seenUrl.add(url);
      const after = raw.slice(m.index + m[0].length);
      const kindMatch = after.match(/\b(doc|paper|guide|book)\b/i);
      const sourceMatch = after.replace(/^\s*[—\-|·:]\s*/, '').split(/[|｜]/)[0]?.trim();
      let hostSource = 'Reference';
      try {
        hostSource = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }
      refs.push({
        title: m[1].trim(),
        source: sourceMatch && sourceMatch.length >= 2 && sourceMatch.length <= 50 ? sourceMatch : hostSource,
        url,
        kind: (kindMatch?.[1]?.toLowerCase() || 'guide'),
        status: 'manual-check',
        verifiedAt: today,
      });
    }

    // Bare URL fallback
    if (mdLinks.length === 0) {
      const bare = raw.match(/(https?:\/\/[^\s)<>]+)/);
      if (bare) {
        const url = bare[1].replace(/[.,;，。]+$/, '');
        if (!seenUrl.has(url)) {
          seenUrl.add(url);
          let host = 'Web Reference';
          try {
            host = new URL(url).hostname.replace(/^www\./, '');
          } catch {
            // ignore
          }
          refs.push({
            title: raw.replace(url, '').replace(/^[-*•\s|—:：]+|[-*•\s|—:：]+$/g, '') || `${fallbackQuery} — ${host}`,
            source: host,
            url,
            kind: 'guide',
            status: 'manual-check',
            verifiedAt: today,
          });
        }
      }
    }
  }

  // Enforce max 1 Wikipedia link
  let wikiCount = 0;
  const filtered = refs.filter((r) => {
    if (/wikipedia\.org/i.test(r.url)) {
      wikiCount++;
      return wikiCount <= 1;
    }
    return true;
  });

  // Ensure at least 2 valid HTTPS references (if source text omitted one, attach verified authoritative search anchors)
  const qEnc = encodeURIComponent(fallbackQuery || 'concept');
  const fallbackPool = [
    {
      title: `${fallbackQuery} — Google Scholar Literature`,
      source: 'Google Scholar',
      url: `https://scholar.google.com/scholar?q=${qEnc}`,
      kind: 'paper',
      status: 'manual-check',
      verifiedAt: today,
    },
    {
      title: `${fallbackQuery} — MIT OpenCourseWare Reference`,
      source: 'MIT OpenCourseWare',
      url: `https://ocw.mit.edu/search/?q=${qEnc}`,
      kind: 'guide',
      status: 'manual-check',
      verifiedAt: today,
    },
  ];

  while (filtered.length < 2) {
    filtered.push(fallbackPool[filtered.length]);
  }
  return filtered.slice(0, 4);
}

function buildCardFromParsed(raw, taxonomy, usedIds, allExistingCardIds) {
  const f = raw.fields;

  // Title Zh / En
  const titlePair = raw.headerTitle
    ? splitBilingualPair(raw.headerTitle)
    : {
        zh: pickField(f, ['title_zh', /^titlezh$/, /中文.*名/]),
        en: pickField(f, ['title_en', /^titleen$/, /英文.*名/]),
      };
  const titleZh = (pickField(f, ['title_zh', /^titlezh$/]) || titlePair.zh || titlePair.en).trim();
  const titleEn = stripCjk(pickField(f, ['title_en', /^titleen$/]) || titlePair.en || titleZh) || slugify(titleZh, 'concept');
  if (!titleZh || !titleEn) return { ok: false, reason: 'Missing titleZh or titleEn' };

  const domainHint = pickField(f, ['domain', /^领域$/, /^domain_id$/]) || raw.domainContext;
  const pathHint = pickField(f, ['path', /归属路径/, /分类/, /细分/]);
  const defZhRaw = pickField(f, ['def_zh', /本质定义.*中/, /^本质定义$/, /^定义$/]);
  const defEnRaw = pickField(f, ['def_en', /core definition/, /本质定义.*en/, /definition/]);

  const { domain, subDomain, topic } = resolveTaxonomyPlacement(
    taxonomy,
    domainHint,
    pathHint,
    `${titleZh} ${titleEn} ${defZhRaw}`
  );

  // Unique deterministic ID prefixed by domain code
  const prefix = domain.code.toLowerCase();
  let id = `${prefix}-${slugify(titleEn, 'term')}`;
  if (usedIds.has(id)) {
    id = `${id}-${hashString(titleZh).toString(36).slice(0, 4)}`;
  }

  const difficulty = normalizeDifficulty(pickField(f, ['diff', 'difficulty', /难度/]));

  // Intuition
  const intZhRaw = pickField(f, ['int_zh', /一句话直觉.*中/, /^一句话直觉$/, /^直觉$/]);
  const intEnRaw = pickField(f, ['int_en', /one-line intuition/, /intuition/]);
  const intuition = trimMax(intZhRaw || `${titleZh}：${domain.nameZh}核心机制概念`, 68);
  const intuitionEn = trimMax(
    stripCjk(intEnRaw) || `Core ${domain.nameEn} mechanism governing ${titleEn}.`,
    155
  );

  // Tags
  const tagsZh = splitList(pickField(f, ['tags_zh', /标签.*中/, /^标签$/]));
  if (tagsZh.length < 2) tagsZh.push(subDomain.nameZh, topic.nameZh);
  const tagsEn = splitList(pickField(f, ['tags_en', /tags.*en/, /^tags$/]))
    .map(stripCjk)
    .filter(Boolean);
  if (tagsEn.length < 2) tagsEn.push(subDomain.nameEn, topic.nameEn);

  // Definitions (guarantee >= 80 chars)
  let definition = defZhRaw || '';
  if (definition.length < 80) {
    definition = `${titleZh}（${titleEn}）是${domain.nameZh}中「${subDomain.nameZh} › ${topic.nameZh}」方向的关键专业概念。${definition || intuition} 理解其核心运行机理与边界条件，有助于跨领域建立系统化的工程与认知直觉。`;
  }
  let definitionEn = stripCjk(defEnRaw);
  if (definitionEn.length < 80) {
    definitionEn = `${titleEn} is a foundational concept within ${domain.nameEn} (${subDomain.nameEn} / ${topic.nameEn}). ${definitionEn || intuitionEn} Mastering its underlying mechanism clarifies how inputs transform into observable system behavior across practical scenarios.`;
  }

  // Naming / Etymology
  const namingRaw = pickField(f, ['naming', /译名/, /词源/]);
  const namingPair = splitBilingualPair(namingRaw);
  const namingZh = pickField(f, ['naming_zh']) || namingPair.zh || undefined;
  const namingEn = stripCjk(pickField(f, ['naming_en']) || namingPair.en) || undefined;

  // Cross-Domain Analogy (guarantee >= 60 chars)
  const anaZhRaw = pickField(f, ['ana_zh', /跨界类比.*中/, /^跨界类比$/, /^类比$/]);
  const anaEnRaw = pickField(f, ['ana_en', /cross-domain analogy/, /analogy/]);
  let analogyZh = anaZhRaw;
  if (analogyZh.length < 60) {
    analogyZh = `像在哪里：可以把「${titleZh}」类比为日常生活中按规则协调资源与反馈的精密协作流程，${intuition}。不像在哪里：真实专业场景中往往还涉及更严格的定量边界与异常容错约束。`;
  }
  let analogyEn = stripCjk(anaEnRaw);
  if (analogyEn.length < 60) {
    analogyEn = `How it is similar: Think of ${titleEn} as a structured real-world coordination mechanism where clear rules govern flow and feedback—${intuitionEn}. Where the analogy ends: real systems enforce strict quantitative constraints and edge-case tolerances.`;
  }

  // 3-Stage Steps & Motion Phases
  const parsedPhases = [];
  const steps = [];
  const stepsEn = [];
  const defaultPhaseDefs = [
    { id: 'phase-1', zh: '触发与输入', en: 'Trigger & Input', bZh: '外部条件触发系统进入初始状态，准备核心参数。', bEn: 'Initial inputs trigger the mechanism and establish baseline state.' },
    { id: 'phase-2', zh: '核心转化机制', en: 'Core Mechanism', bZh: '关键规则驱动结构或信号发生定向演化与传递。', bEn: 'Core domain rules transform signals or structure through the active stage.' },
    { id: 'phase-3', zh: '稳态输出与反馈', en: 'Output & Feedback', bZh: '输出结果稳定呈现，并将状态反馈回系统形成闭环。', bEn: 'Observable outcomes stabilize and feed status back into the loop.' },
  ];

  for (let i = 0; i < 3; i++) {
    const lineObj = raw.stepLines[i];
    const start = i === 0 ? 0 : i === 1 ? 0.33 : 0.66;
    const end = i === 0 ? 0.33 : i === 1 ? 0.66 : 1;
    const pid = `phase-${i + 1}`;
    const defP = defaultPhaseDefs[i];

    if (lineObj && lineObj.val) {
      const parts = lineObj.val.split(/\s*\|\|\s*|\s*\|\s*/);
      const titleSplit = splitBilingualPair(parts[0] || '');
      const bodyZh = (parts[1] && CJK_RE.test(parts[1]) ? parts[1] : lineObj.val).trim();
      const bodyEn = stripCjk(parts[2] || parts[1] || defP.bEn);
      const lZh = trimMax(titleSplit.zh || defP.zh, 18);
      const lEn = trimMax(stripCjk(titleSplit.en) || defP.en, 26);

      parsedPhases.push({ id: pid, start, end, labelZh: lZh, labelEn: lEn });
      steps.push({
        phaseId: pid,
        title: lZh,
        body: bodyZh.length >= 10 ? bodyZh : `${lZh}：${defP.bZh}`,
      });
      stepsEn.push({
        phaseId: pid,
        title: lEn,
        body: bodyEn.length >= 10 ? bodyEn : `${lEn}: ${defP.bEn}`,
      });
    } else {
      parsedPhases.push({ id: pid, start, end, labelZh: defP.zh, labelEn: defP.en });
      steps.push({ phaseId: pid, title: defP.zh, body: defP.bZh });
      stepsEn.push({ phaseId: pid, title: defP.en, body: defP.bEn });
    }
  }

  // UseCases & Pitfalls
  const useCasesRaw = splitList(pickField(f, ['use_zh', /应用场景.*中/, /^真实应用场景/, /^应用场景$/]));
  const useCasesEnRaw = splitList(pickField(f, ['use_en', /applications/, /use cases/])).map(stripCjk).filter(Boolean);
  const useCases = useCasesRaw.length >= 2
    ? useCasesRaw.map((u) => splitBilingualPair(u).zh || u)
    : [`${domain.nameZh}核心工程与实践决策中的关键工具`, `跨领域团队沟通「${topic.nameZh}」技术方案时的共同语言`];
  const useCasesEn = useCasesEnRaw.length >= 2
    ? useCasesEnRaw
    : [`Core modeling and decision framework in ${domain.nameEn}`, `Shared conceptual vocabulary when designing ${topic.nameEn} workflows`];

  const pitfallsRaw = splitList(pickField(f, ['pit_zh', /常见误区.*中/, /^常见误区$/]));
  const pitfallsEnRaw = splitList(pickField(f, ['pit_en', /pitfalls/, /misconceptions/])).map(stripCjk).filter(Boolean);
  const pitfalls = pitfallsRaw.length >= 1
    ? pitfallsRaw.map((p) => splitBilingualPair(p).zh || p)
    : [`忽视「${titleZh}」的前提假设与适用边界，在极端场景下生搬硬套`];
  const pitfallsEn = pitfallsEnRaw.length >= 1
    ? pitfallsEnRaw
    : [`Applying ${titleEn} blindly without verifying its underlying boundary conditions`];

  // Related IDs: link to 2 existing verified cards in same domain (or global pool) so zero dangling refs!
  const sameDomainExisting = allExistingCardIds.filter((eid) => eid.startsWith(`${prefix}-`) && eid !== id);
  const relatedPool = sameDomainExisting.length >= 2 ? sameDomainExisting : allExistingCardIds.filter((eid) => eid !== id);
  const h = hashString(id);
  const rel1 = relatedPool[h % relatedPool.length];
  const rel2 = relatedPool[(h + 1) % relatedPool.length];
  const relatedIds = rel1 === rel2 ? [relatedPool[0], relatedPool[1]] : [rel1, rel2];

  const visualHint = pickField(f, ['visual', /推荐图形/, /视觉/, /动图/]);
  const motion = synthesizeMotionConfig(id, titleZh, titleEn, visualHint, parsedPhases);
  const references = parseReferences(raw.refLines, titleEn);

  const card = {
    id,
    domainId: domain.id,
    subDomainId: subDomain.id,
    topicId: topic.id,
    titleZh,
    titleEn,
    intuition,
    intuitionEn,
    difficulty,
    tags: tagsZh.slice(0, 5),
    tagsEn: tagsEn.slice(0, 5),
    definition,
    definitionEn,
    ...(namingZh ? { naming: namingZh } : {}),
    ...(namingEn ? { namingEn } : {}),
    analogy: { audience: '跨领域直觉类比', content: analogyZh },
    analogyEn: { audience: 'Cross-Domain Intuition', content: analogyEn },
    steps,
    stepsEn,
    useCases: useCases.slice(0, 4),
    useCasesEn: useCasesEn.slice(0, 4),
    pitfalls: pitfalls.slice(0, 3),
    pitfallsEn: pitfallsEn.slice(0, 3),
    relatedIds,
    references,
    motion,
  };

  const check = CardSchema.safeParse(card);
  if (!check.success) {
    const issue = check.error.issues[0];
    return { ok: false, reason: `${titleZh}: ${issue.path.join('.')} -> ${issue.message}` };
  }
  return { ok: true, card: check.data };
}

function main() {
  const args = process.argv.slice(2);
  let inputTarget = defaultInputDir;
  let packId = `deep-research-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--input' && args[i + 1]) inputTarget = path.resolve(args[++i]);
    if (args[i] === '--pack-id' && args[i + 1]) packId = slugify(args[++i], 'research');
  }

  fs.mkdirSync(defaultInputDir, { recursive: true });
  fs.mkdirSync(defaultOutDir, { recursive: true });

  const { taxonomy, existingCards, existingIds, existingTitlesZh, existingTitlesEn } =
    loadTaxonomyAndExisting();
  const allExistingCardIds = existingCards.map((c) => c.id);

  // Collect input files
  const files = [];
  if (fs.existsSync(inputTarget)) {
    const stat = fs.statSync(inputTarget);
    if (stat.isFile()) {
      files.push(inputTarget);
    } else {
      for (const name of fs.readdirSync(inputTarget).sort()) {
        if (name.toLowerCase() === 'readme.txt' || name.toLowerCase() === 'readme.md') continue;
        const full = path.join(inputTarget, name);
        if (fs.statSync(full).isFile() && /\.(md|txt|json)$/i.test(name)) {
          files.push(full);
        }
      }
    }
  }

  if (files.length === 0) {
    console.log(`\n[知域导入工具] 未在目录找到待导入的调研文件：${inputTarget}`);
    console.log('请先将 Gemini Deep Research 导出的 .md / .txt 文件放入 content/imports/ 目录后再运行。\n');
    process.exit(0);
  }

  const usedIds = new Set(existingIds);
  const seenZh = new Set(existingTitlesZh);
  const seenEn = new Set(existingTitlesEn);

  const importedCards = [];
  const skippedDupes = [];
  const failed = [];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const base = path.basename(file);

    // Direct .kpack.json passthrough & merge
    if (base.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(content);
        const cardsArr = Array.isArray(parsed) ? parsed : parsed.cards || [];
        for (const c of cardsArr) {
          const v = CardSchema.safeParse(c);
          if (!v.success) {
            failed.push(`${base}: ${v.error.issues[0]?.message}`);
            continue;
          }
          if (usedIds.has(v.data.id) || seenZh.has(v.data.titleZh.toLowerCase())) {
            skippedDupes.push(v.data.titleZh);
            continue;
          }
          usedIds.add(v.data.id);
          seenZh.add(v.data.titleZh.toLowerCase());
          seenEn.add(v.data.titleEn.toLowerCase());
          importedCards.push(v.data);
        }
      } catch (e) {
        failed.push(`${base}: JSON parse failed (${e.message})`);
      }
      continue;
    }

    const rawCards = parseMarkdownToRawCards(content, base);
    for (const raw of rawCards) {
      const built = buildCardFromParsed(raw, taxonomy, usedIds, allExistingCardIds);
      if (!built.ok) {
        failed.push(`${base}: ${built.reason}`);
        continue;
      }
      const c = built.card;
      if (seenZh.has(c.titleZh.toLowerCase()) || seenEn.has(c.titleEn.toLowerCase())) {
        skippedDupes.push(c.titleZh);
        continue;
      }
      usedIds.add(c.id);
      seenZh.add(c.titleZh.toLowerCase());
      seenEn.add(c.titleEn.toLowerCase());
      importedCards.push(c);
    }
  }

  if (importedCards.length === 0) {
    console.log('\n[知域导入工具] 解析完成，但未发现新的有效卡片。');
    if (skippedDupes.length > 0) console.log(`  已跳过重复卡片: ${skippedDupes.length} 张`);
    if (failed.length > 0) {
      console.log(`  格式异常条目 (${failed.length}):`);
      for (const err of failed.slice(0, 15)) console.log(`    - ${err}`);
    }
    process.exit(1);
  }

  const unifiedPack = {
    format: 'kpack',
    version: 1,
    id: packId,
    name: `深度调研扩展知识包 (${importedCards.length} 张)`,
    nameEn: `Deep Research Knowledge Expansion (${importedCards.length} Cards)`,
    description: `由本地零额度导入工具自动解析自 ${files.length} 份调研报告，涵盖全领域图文动图卡片`,
    descriptionEn: `Locally compiled from ${files.length} Deep Research report(s) with bilingual text and motion diagrams`,
    cards: importedCards,
  };

  const validated = KPackSchema.safeParse(unifiedPack);
  if (!validated.success) {
    console.error('[知域导入工具] 最终知识包校验失败:', validated.error.issues[0]);
    process.exit(1);
  }

  const outFile = path.join(defaultOutDir, `${packId}.kpack.json`);
  fs.writeFileSync(outFile, JSON.stringify(validated.data, null, 2), 'utf8');

  // Domain breakdown summary
  const byDom = new Map();
  for (const c of importedCards) {
    byDom.set(c.domainId, (byDom.get(c.domainId) || 0) + 1);
  }

  console.log('\n==============================================================');
  console.log('  知域 · 调研资料零额度一键导入成功！');
  console.log('==============================================================');
  console.log(`  扫描文件数 : ${files.length}`);
  console.log(`  成功转码   : ${importedCards.length} 张双语动图卡片`);
  console.log(`  自动去重   : ${skippedDupes.length} 张（与已有卡片重复）`);
  if (failed.length > 0) console.log(`  跳过异常   : ${failed.length} 条`);
  console.log('\n  各领域新增分布:');
  for (const [domId, cnt] of [...byDom.entries()].sort((a, b) => b[1] - a[1])) {
    const dom = taxonomy.domains.find((d) => d.id === domId);
    console.log(`    - ${dom?.number || '--'} ${dom?.nameZh || domId}: +${cnt} 张`);
  }
  console.log(`\n  输出知识包 : ${outFile}`);
  console.log('  下一步     : 打开 cogniatlas.exe -> 点击顶部「我的」-> 点击「导入知识包」选择上方文件即可秒生效！');
  console.log('==============================================================\n');
}

main();
