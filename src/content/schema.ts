import { z } from 'zod';

export const TaxonomyNodeKindSchema = z.enum([
  'domain',
  'branch',
  'ecosystem',
  'stack',
  'topic',
]);

export type TaxonomyNodeKind = z.infer<typeof TaxonomyNodeKindSchema>;

export interface TaxonomyNode {
  id: string;
  number?: string;
  code?: string;
  kind: TaxonomyNodeKind;
  nameZh: string;
  nameEn: string;
  shortZh?: string;
  shortEn?: string;
  taglineZh?: string;
  taglineEn?: string;
  color?: string;
  geometryIndex?: number;
  children?: TaxonomyNode[];
}

export const TaxonomyNodeSchema: z.ZodType<TaxonomyNode> = z.lazy(() =>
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

export const TaxonomySchema = z.object({
  version: z.literal(2),
  nodes: z.array(TaxonomyNodeSchema).min(6),
});

export const MotionPhaseSchema = z.object({
  id: z.string().min(1),
  start: z.number().min(0).max(1),
  end: z.number().min(0).max(1),
  labelZh: z.string().min(1),
  labelEn: z.string().min(1),
});

export const CardReferenceSchema = z.object({
  title: z.string().min(2),
  source: z.string().min(2),
  url: z.string().url(),
  kind: z.enum(['doc', 'paper', 'guide', 'book']),
  status: z.enum(['ok', 'manual-check']),
  verifiedAt: z.string().min(8),
});

const CardStepSchema = z.object({
  phaseId: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(10),
});

export const CardSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** Arbitrary-depth recursive taxonomy node ID (preferred). Falls back to topicId/subDomainId/domainId. */
    nodeId: z.string().regex(/^[a-z0-9-]+$/).optional(),
    domainId: z.string().min(1).optional(),
    subDomainId: z.string().min(1).optional(),
    topicId: z.string().min(1).optional(),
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
    steps: z.array(CardStepSchema).min(3),
    stepsEn: z.array(CardStepSchema).min(3).optional(),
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
  })
  .refine((c) => Boolean(c.nodeId || c.topicId || c.subDomainId || c.domainId), {
    message: 'Card must specify nodeId or legacy taxonomy IDs (topicId/subDomainId/domainId)',
  });

export const KPackSchema = z.object({
  format: z.literal('kpack'),
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  nameEn: z.string().min(1).optional(),
  description: z.string().optional(),
  descriptionEn: z.string().optional(),
  /** Optional custom recursive branches contributed by an extension pack */
  nodes: z.array(TaxonomyNodeSchema).optional(),
  cards: z.array(CardSchema),
});

export type Taxonomy = z.infer<typeof TaxonomySchema>;
export type MotionPhase = z.infer<typeof MotionPhaseSchema>;
export type CardReference = z.infer<typeof CardReferenceSchema>;
export type Card = z.infer<typeof CardSchema>;
export type KPack = z.infer<typeof KPackSchema>;

/**
 * Resolves a card's authoritative leaf taxonomy node ID.
 */
export function getCardTargetNodeId(card: Card): string {
  return card.nodeId ?? card.topicId ?? card.subDomainId ?? card.domainId ?? 'cs';
}

/**
 * Validates that motion phases are contiguous and cover [0, 1] completely.
 */
export function validatePhaseRange(phases: MotionPhase[]): string | null {
  if (phases.length < 3) return 'At least 3 motion phases are required';
  if (Math.abs(phases[0].start - 0) > 1e-5) {
    return `First phase must start at 0, got ${phases[0].start}`;
  }
  const last = phases[phases.length - 1];
  if (Math.abs(last.end - 1) > 1e-5) {
    return `Last phase must end at 1, got ${last.end}`;
  }
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (p.end <= p.start) {
      return `Phase "${p.id}" has invalid interval [${p.start}, ${p.end}]`;
    }
    if (i > 0) {
      const prev = phases[i - 1];
      if (Math.abs(p.start - prev.end) > 1e-5) {
        return `Gap/overlap between "${prev.id}" (${prev.end}) and "${p.id}" (${p.start})`;
      }
    }
  }
  return null;
}
