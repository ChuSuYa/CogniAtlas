import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';

const FOCUS_GRAIN_FRAG = `
uniform float uTime;
uniform float uFocusBlend;
uniform float uGrainStrength;
uniform float uLightTheme;

float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 col = inputColor;

  // Post-processing 8px blur & 40% brightness dim for focus state (Section 3.4 — no CSS backdrop-filter)
  if (uFocusBlend > 0.002) {
    vec2 px = texelSize * (8.0 * uFocusBlend);
    vec4 acc = inputColor * 0.18;
    // 12-tap dual-ring disc blur
    acc += texture2D(inputBuffer, clamp(uv + vec2( 1.0,  0.0) * px * 0.5, 0.001, 0.999)) * 0.085;
    acc += texture2D(inputBuffer, clamp(uv + vec2(-1.0,  0.0) * px * 0.5, 0.001, 0.999)) * 0.085;
    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.0,  1.0) * px * 0.5, 0.001, 0.999)) * 0.085;
    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.0, -1.0) * px * 0.5, 0.001, 0.999)) * 0.085;

    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.866,  0.5) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2(-0.866,  0.5) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.866, -0.5) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2(-0.866, -0.5) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.5,  0.866) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2(-0.5,  0.866) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2( 0.5, -0.866) * px, 0.001, 0.999)) * 0.06;
    acc += texture2D(inputBuffer, clamp(uv + vec2(-0.5, -0.866) * px, 0.001, 0.999)) * 0.06;

    col = mix(inputColor, acc, uFocusBlend);

    if (uLightTheme > 0.5) {
      // Softly mute background into archival paper tone in light mode
      col.rgb = mix(col.rgb, vec3(0.949, 0.937, 0.906), uFocusBlend * 0.52);
    } else {
      // Dim brightness to 40% in dark mode (Section 3.4)
      col.rgb *= mix(1.0, 0.40, uFocusBlend);
    }
  }

  // Time-varying monochrome film grain (0.035 dark, 0.0175 light — Section 2.3 & 2.8)
  float n = grainHash(gl_FragCoord.xy + fract(uTime * 17.31) * 512.0) - 0.5;
  col.rgb = clamp(col.rgb + n * uGrainStrength, 0.0, 4.0);

  outputColor = col;
}
`;

class FocusAndGrainEffect extends Effect {
  constructor() {
    super('FocusAndGrainEffect', FOCUS_GRAIN_FRAG, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform<number>>([
        ['uTime', new THREE.Uniform(0)],
        ['uFocusBlend', new THREE.Uniform(0)],
        ['uGrainStrength', new THREE.Uniform(0.024)],
        ['uLightTheme', new THREE.Uniform(0)],
      ]),
    });
  }

  public setTime(t: number): void {
    const u = this.uniforms.get('uTime');
    if (u) u.value = t;
  }

  public setFocusBlend(v: number): void {
    const u = this.uniforms.get('uFocusBlend');
    if (u) u.value = v;
  }

  public setTheme(isLight: boolean): void {
    const uLight = this.uniforms.get('uLightTheme');
    const uGrain = this.uniforms.get('uGrainStrength');
    if (uLight) uLight.value = isLight ? 1 : 0;
    if (uGrain) uGrain.value = isLight ? 0.012 : 0.024;
  }
}

/**
 * Post-processing stack matching Section 2.8 verbatim:
 * - Bloom: intensity 0.6, luminanceThreshold 0.75, radius 0.4 (dark theme only)
 * - Vignette: offset 0.3, darkness 0.55
 * - Film grain: strength 0.035 (50% in light theme), time-varying
 * - Tone mapping: ACES Filmic
 * - Focus blur (8px) & 40% dim inside composer (no CSS backdrop-filter)
 * Explicitly excludes chromatic aberration, scanlines, glitch, and lens flare.
 */
export class PostFxPipeline {
  private readonly composer: EffectComposer;
  private readonly bloomEffect: BloomEffect;
  private readonly vignetteEffect: VignetteEffect;
  private readonly focusGrainEffect: FocusAndGrainEffect;
  private isLightTheme = false;
  private baseBloomIntensity = 0.6;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ) {
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.UnsignedByteType,
      multisampling: 0,
    });

    const renderPass = new RenderPass(scene, camera);

    this.bloomEffect = new BloomEffect({
      intensity: 0.6,
      luminanceThreshold: 0.75,
      luminanceSmoothing: 0.16,
      mipmapBlur: true,
      radius: 0.4,
      resolutionScale: 0.5,
    });

    this.focusGrainEffect = new FocusAndGrainEffect();

    this.vignetteEffect = new VignetteEffect({
      offset: 0.3,
      darkness: 0.55,
    });

    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });

    const effectPass = new EffectPass(
      camera,
      this.bloomEffect,
      this.focusGrainEffect,
      this.vignetteEffect,
      toneMappingEffect
    );

    this.composer.addPass(renderPass);
    this.composer.addPass(effectPass);
  }

  public setTheme(isLight: boolean): void {
    this.isLightTheme = isLight;
    this.bloomEffect.intensity = isLight ? 0 : this.baseBloomIntensity;
    this.vignetteEffect.darkness = isLight ? 0.24 : 0.55;
    this.focusGrainEffect.setTheme(isLight);
  }

  public setBloomSpike(delta: number): void {
    if (this.isLightTheme) {
      this.bloomEffect.intensity = 0;
    } else {
      this.bloomEffect.intensity = this.baseBloomIntensity + delta;
    }
  }

  public setFocusBlend(blend: number): void {
    this.focusGrainEffect.setFocusBlend(blend);
  }

  public setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  public render(dt: number, elapsed: number): void {
    this.focusGrainEffect.setTime(elapsed);
    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
  }
}
