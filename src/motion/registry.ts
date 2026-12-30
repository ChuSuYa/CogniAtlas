import type { Scene } from './kit';

// 15 A-class handcrafted hero scenes (Section 6.3)
import { dollyZoomScene } from './hero/dolly-zoom';
import { uvUnwrapScene } from './hero/uv-unwrap';
import { eventLoopScene } from './hero/event-loop';
import { selfAttentionScene } from './hero/self-attention';
import { raftConsensusScene } from './hero/raft-consensus';
import { diffusionDenoisingScene } from './hero/diffusion-denoising';
import { raytracingGiScene } from './hero/raytracing-gi';
import { riggingWeightsScene } from './hero/rigging-weights';
import { jlCutScene } from './hero/jl-cut';
import { kuleshovEffectScene } from './hero/kuleshov-effect';
import { threePointLightingScene } from './hero/three-point-lighting';
import { orderBookScene } from './hero/order-book';
import { doubleSlitScene } from './hero/double-slit';
import { fourierTransformScene } from './hero/fourier-transform';
import { vdomDiffScene } from './hero/vdom-diff';

// 10 B-class parameterized templates (Section 6.4)
import { timelineTracksScene } from './templates/timeline-tracks';
import { nodeFlowScene } from './templates/node-flow';
import { curvePlotScene } from './templates/curve-plot';
import { pipelineQueueScene } from './templates/pipeline-queue';
import { splitCompareScene } from './templates/split-compare';
import { geoTransformScene } from './templates/geo-transform';
import { waveSpectrumScene } from './templates/wave-spectrum';
import { topDownStageScene } from './templates/top-down-stage';
import { ringHashScene } from './templates/ring-hash';
import { layoutGridScene } from './templates/layout-grid';

export const HERO_SCENES: Record<string, Scene> = {
  'dolly-zoom': dollyZoomScene,
  'uv-unwrap': uvUnwrapScene,
  'event-loop': eventLoopScene,
  'self-attention': selfAttentionScene,
  'raft-consensus': raftConsensusScene,
  'diffusion-denoising': diffusionDenoisingScene,
  'raytracing-gi': raytracingGiScene,
  'rigging-weights': riggingWeightsScene,
  'jl-cut': jlCutScene,
  'kuleshov-effect': kuleshovEffectScene,
  'three-point-lighting': threePointLightingScene,
  'order-book': orderBookScene,
  'double-slit': doubleSlitScene,
  'fourier-transform': fourierTransformScene,
  'vdom-diff': vdomDiffScene,
};

export const TEMPLATE_SCENES: Record<string, Scene> = {
  'timeline-tracks': timelineTracksScene,
  'node-flow': nodeFlowScene,
  'curve-plot': curvePlotScene,
  'pipeline-queue': pipelineQueueScene,
  'split-compare': splitCompareScene,
  'geo-transform': geoTransformScene,
  'wave-spectrum': waveSpectrumScene,
  'top-down-stage': topDownStageScene,
  'ring-hash': ringHashScene,
  'layout-grid': layoutGridScene,
};

export function resolveMotionScene(kind: 'hero' | 'template', sceneId: string): Scene | undefined {
  return kind === 'hero' ? HERO_SCENES[sceneId] : TEMPLATE_SCENES[sceneId];
}

export function isRegisteredScene(kind: 'hero' | 'template', sceneId: string): boolean {
  return Boolean(resolveMotionScene(kind, sceneId));
}
