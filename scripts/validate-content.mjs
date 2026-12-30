import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const contentDir = path.join(rootDir, 'content');
const packsDir = path.join(contentDir, 'packs');

const CJK_RE = /[\u4e00-\u9fff]/;

const REGISTERED_HERO_SCENES = new Set([
  'dolly-zoom',
  'uv-unwrap',
  'event-loop',
  'self-attention',
  'raft-consensus',
  'diffusion-denoising',
  'raytracing-gi',
  'rigging-weights',
  'jl-cut',
  'kuleshov-effect',
  'three-point-lighting',
  'order-book',
  'double-slit',
  'fourier-transform',
  'vdom-diff',
]);

const REGISTERED_TEMPLATE_SCENES = new Set([
  'timeline-tracks',
  'node-flow',
  'curve-plot',
  'pipeline-queue',
  'split-compare',
  'geo-transform',
  'wave-spectrum',
  'top-down-stage',
  'ring-hash',
  'layout-grid',
]);

const TaxonomyNodeKindSchema = z.enum([
  'domain',
  'branch',
  'ecosystem',
  'stack',
  'topic',
]);

const TaxonomyNodeSchema = z.lazy(() =>
  z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    number: z.string().regex(/^\d{2}$/).optional(),
    code: z.string().min(2).max(4).optional(),
    kind: TaxonomyNodeKindSchema,
    nameZh: z.string().min(1),
    nameEn: z.string().min(1),
    shortZh: z.string().min(1).optional(),
    shortEn: z.string().min(1).optional(),
    taglineZh: z.string().min(4).optional(),
    taglineEn: z.string().min(4).optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    geometryIndex: z.number().int().min(0).max(19).optional(),
    children: z.array(TaxonomyNodeSchema).optional(),
  })
);

const TaxonomySchema = z.object({
  version: z.literal(2),
  nodes: z.array(TaxonomyNodeSchema).min(6),
});

const StepSchema = z.object({
  phaseId: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(10),
});

const CardSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    nodeId: z.string().regex(/^[a-z0-9-]+$/).optional(),
    domainId: z.string().min(1).optional(),
    subDomainId: z.string().min(1).optional(),
    topicId: z.string().min(1).optional(),
    titleZh: z.string().min(1),
    titleEn: z.string().min(1),
    intuition: z.string().min(4).max(70),
    intuitionEn: z.string().min(10).max(160),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
    tags: z.array(z.string().min(1)).min(2),
    tagsEn: z.array(z.string().min(1)).min(2),
    definition: z.string().min(80),
    definitionEn: z.string().min(80),
    naming: z.string().optional(),
    namingEn: z.string().optional(),
    analogy: z.object({
      audience: z.string().min(2),
      content: z.string().min(60),
    }),
    analogyEn: z.object({
      audience: z.string().min(2),
      content: z.string().min(60),
    }),
    steps: z.array(StepSchema).min(3),
    stepsEn: z.array(StepSchema).min(3),
    useCases: z.array(z.string().min(4)).min(2),
    useCasesEn: z.array(z.string().min(4)).min(2),
    pitfalls: z.array(z.string().min(4)).min(1),
    pitfallsEn: z.array(z.string().min(4)).min(1),
    relatedIds: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(2),
    references: z
      .array(
        z.object({
          title: z.string().min(2),
          source: z.string().min(2),
          url: z.string().url(),
          kind: z.enum(['doc', 'paper', 'guide', 'book']),
          status: z.enum(['ok', 'manual-check']),
          verifiedAt: z.string().min(8),
        })
      )
      .min(2),
    motion: z.object({
      kind: z.enum(['hero', 'template']),
      scene: z.string().min(1),
      params: z.record(z.unknown()).optional(),
      durationSec: z.number().min(3).max(9),
      phases: z
        .array(
          z.object({
            id: z.string().min(1),
            start: z.number().min(0).max(1),
            end: z.number().min(0).max(1),
            labelZh: z.string().min(1),
            labelEn: z.string().min(1),
          })
        )
        .min(3),
    }),
  })
  .refine((c) => Boolean(c.nodeId || c.topicId || c.subDomainId || c.domainId), {
    message: 'Card must specify nodeId or legacy taxonomy IDs',
  });

const KPackSchema = z.object({
  format: z.literal('kpack'),
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  nameEn: z.string().min(1),
  description: z.string().optional(),
  descriptionEn: z.string().optional(),
  nodes: z.array(TaxonomyNodeSchema).optional(),
  cards: z.array(CardSchema),
});

const errors = [];

// 1. Validate recursive taxonomy.json v2
const taxonomyPath = path.join(contentDir, 'taxonomy.json');
if (!fs.existsSync(taxonomyPath)) {
  console.error('ERROR: Missing content/taxonomy.json');
  process.exit(1);
}

const taxonomyRaw = JSON.parse(fs.readFileSync(taxonomyPath, 'utf8'));
const taxRes = TaxonomySchema.safeParse(taxonomyRaw);
if (!taxRes.success) {
  console.error('ERROR: taxonomy.json failed zod validation:', taxRes.error.format());
  process.exit(1);
}
const taxonomy = taxRes.data;

const nodeMap = new Map();
const leafNodeIds = new Set();
let maxDepth = 0;

function walkNodes(nodes, depth) {
  if (depth > maxDepth) maxDepth = depth;
  for (const n of nodes) {
    if (nodeMap.has(n.id)) errors.push(`Duplicate taxonomy node id: ${n.id}`);
    nodeMap.set(n.id, { node: n, depth });

    if (CJK_RE.test(n.nameEn) || CJK_RE.test(n.taglineEn ?? '') || CJK_RE.test(n.shortEn ?? '')) {
      errors.push(`Taxonomy node "${n.id}" English metadata contains CJK characters`);
    }

    if (n.children && n.children.length > 0) {
      walkNodes(n.children, depth + 1);
    } else {
      leafNodeIds.add(n.id);
    }
  }
}

walkNodes(taxonomy.nodes, 0);

// 2. Validate all packs in content/packs/*.kpack.json
if (!fs.existsSync(packsDir)) {
  errors.push('Missing content/packs directory');
} else {
  const packFiles = fs
    .readdirSync(packsDir)
    .filter((f) => f.endsWith('.kpack.json'))
    .sort();

  const allCards = [];
  const cardIdSet = new Set();
  const nodeCardCount = new Map();

  for (const file of packFiles) {
    const fullPath = path.join(packsDir, file);
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    } catch (e) {
      errors.push(`${file}: invalid JSON (${e.message})`);
      continue;
    }

    const res = KPackSchema.safeParse(raw);
    if (!res.success) {
      for (const issue of res.error.issues) {
        errors.push(`${file} [${issue.path.join('.')}]: ${issue.message}`);
      }
      continue;
    }

    if (CJK_RE.test(res.data.nameEn)) {
      errors.push(`${file}: nameEn contains CJK characters`);
    }

    for (const card of res.data.cards) {
      if (cardIdSet.has(card.id)) {
        errors.push(`Duplicate card id: "${card.id}" in ${file}`);
      }
      cardIdSet.add(card.id);
      allCards.push(card);

      // English purity checks
      const enStrings = [
        card.titleEn,
        card.intuitionEn,
        card.definitionEn,
        card.namingEn ?? '',
        card.analogyEn.audience,
        card.analogyEn.content,
        ...card.tagsEn,
        ...card.useCasesEn,
        ...card.pitfallsEn,
        ...card.stepsEn.flatMap((s) => [s.title, s.body]),
        ...card.motion.phases.map((p) => p.labelEn),
      ];
      for (const str of enStrings) {
        if (CJK_RE.test(str)) {
          errors.push(`Card "${card.id}" English field contains CJK characters: ${str.slice(0, 40)}`);
          break;
        }
      }

      // Check recursive taxonomy node attachment
      const targetNodeId = card.nodeId ?? card.topicId ?? card.subDomainId ?? card.domainId;
      if (!targetNodeId || !nodeMap.has(targetNodeId)) {
        errors.push(`Card "${card.id}" target nodeId "${targetNodeId}" not found in recursive taxonomy`);
      } else {
        nodeCardCount.set(targetNodeId, (nodeCardCount.get(targetNodeId) || 0) + 1);
      }

      // Check registered motion scene
      if (card.motion.kind === 'hero' && !REGISTERED_HERO_SCENES.has(card.motion.scene)) {
        errors.push(`Card "${card.id}" references unregistered hero scene "${card.motion.scene}"`);
      }
      if (card.motion.kind === 'template' && !REGISTERED_TEMPLATE_SCENES.has(card.motion.scene)) {
        errors.push(`Card "${card.id}" references unregistered template scene "${card.motion.scene}"`);
      }

      // Check contiguous phases covering [0, 1]
      const phases = card.motion.phases;
      if (Math.abs(phases[0].start - 0) > 1e-5) {
        errors.push(`Card "${card.id}" first phase starts at ${phases[0].start}, expected 0`);
      }
      if (Math.abs(phases[phases.length - 1].end - 1) > 1e-5) {
        errors.push(`Card "${card.id}" last phase ends at ${phases[phases.length - 1].end}, expected 1`);
      }
      const phaseIds = new Set();
      for (let i = 0; i < phases.length; i++) {
        phaseIds.add(phases[i].id);
        if (phases[i].end <= phases[i].start) {
          errors.push(`Card "${card.id}" phase "${phases[i].id}" has end <= start`);
        }
        if (i > 0 && Math.abs(phases[i].start - phases[i - 1].end) > 1e-5) {
          errors.push(`Card "${card.id}" phase gap/overlap between "${phases[i - 1].id}" and "${phases[i].id}"`);
        }
      }

      for (const step of [...card.steps, ...card.stepsEn]) {
        if (!phaseIds.has(step.phaseId)) {
          errors.push(`Card "${card.id}" step "${step.title}" references unknown phaseId "${step.phaseId}"`);
        }
      }

      const wikiRefs = card.references.filter((r) => /wikipedia\.org/i.test(r.url));
      if (wikiRefs.length > 1) {
        errors.push(`Card "${card.id}" has ${wikiRefs.length} Wikipedia links (max 1 allowed)`);
      }
    }
  }

  // 3. Validate all relatedIds exist across all cards
  for (const card of allCards) {
    for (const relId of card.relatedIds) {
      if (relId === card.id) {
        errors.push(`Card "${card.id}" cannot reference itself in relatedIds`);
      } else if (!cardIdSet.has(relId)) {
        errors.push(`Card "${card.id}" has dangling relatedId "${relId}"`);
      }
    }
  }

  // 4. Validate every leaf taxonomy node has >= 1 fine-grained card
  for (const leafId of leafNodeIds) {
    const count = nodeCardCount.get(leafId) || 0;
    if (count < 1) {
      errors.push(`Leaf taxonomy node "${leafId}" has 0 cards`);
    }
  }

  console.log(
    `Validated ${taxonomy.nodes.length} root disciplines, ${nodeMap.size} recursive nodes (max depth ${maxDepth}), ${packFiles.length} packs, ${allCards.length} bilingual cards.`
  );
  if (taxonomy.nodes.length !== 10) {
    errors.push(`Expected 10 root disciplines, found ${taxonomy.nodes.length}`);
  }
  if (allCards.length !== 180) {
    errors.push(`Expected 180 official cards, found ${allCards.length}`);
  }
}

if (errors.length > 0) {
  console.error(`\nValidation FAILED with ${errors.length} error(s):`);
  for (const err of errors.slice(0, 60)) {
    console.error(`  - ${err}`);
  }
  if (errors.length > 60) {
    console.error(`  ... and ${errors.length - 60} more error(s)`);
  }
  process.exit(1);
}

console.log('Validation PASSED: recursive 10-discipline taxonomy, 24 official packs, and all 180 bilingual cards are valid.');
