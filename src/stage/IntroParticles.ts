import * as THREE from 'three';

const PARTICLE_COUNT = 2000;

const INTRO_VERT = `
attribute vec3 aStart;
attribute vec3 aTarget;
attribute vec3 aDisperse;
attribute float aSeed;

uniform float uGather;    // 0 -> 1 converging into wordmark
uniform float uDisperse;  // 0 -> 1 dispersing into fluid mist
uniform float uTime;
uniform float uPixelRatio;

varying float vAlpha;
varying float vSeed;

float easeOutExpo(float x) {
  return x >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * x);
}

void main() {
  vSeed = aSeed;
  float staggeredGather = clamp((uGather - aSeed * 0.18) / 0.82, 0.0, 1.0);
  float g = easeOutExpo(staggeredGather);
  float d = uDisperse * uDisperse;

  vec3 pos = mix(aStart, aTarget, g);
  pos += vec3(
    sin(uTime * 1.4 + aSeed * 18.0),
    cos(uTime * 1.1 + aSeed * 24.0),
    sin(uTime * 0.9 + aSeed * 13.0)
  ) * 0.035 * (1.0 - g * 0.65);

  pos = mix(pos, aDisperse, d);

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = clamp((2.1 + aSeed * 1.6) * uPixelRatio * (10.0 / max(-mvPos.z, 1.0)), 1.5, 6.5);
  vAlpha = smoothstep(0.0, 0.25, uGather) * (1.0 - smoothstep(0.2, 1.0, uDisperse));
  gl_Position = projectionMatrix * mvPos;
}
`;

const INTRO_FRAG = `
precision highp float;
varying float vAlpha;
varying float vSeed;
uniform float uLightTheme;

void main() {
  float dist = length(gl_PointCoord - 0.5);
  if (dist > 0.5) discard;
  float glow = smoothstep(0.5, uLightTheme > 0.5 ? 0.12 : 0.02, dist);
  vec3 tint = mix(vec3(0.93, 0.94, 0.96), vec3(0.32, 0.86, 0.68), smoothstep(0.65, 1.0, vSeed));
  if (uLightTheme > 0.5) {
    tint = mix(vec3(0.08, 0.09, 0.11), vec3(0.14, 0.42, 0.32), smoothstep(0.65, 1.0, vSeed));
  }
  gl_FragColor = vec4(tint * (uLightTheme > 0.5 ? 1.0 : 1.35), glow * vAlpha * (uLightTheme > 0.5 ? 1.0 : 0.92));
}
`;

/**
 * Renders "知域 · CogniAtlas" onto an offscreen canvas and samples 2000 target particle
 * positions in world space (Section 3.5).
 */
function sampleWordmarkTargets(count: number): Float32Array {
  const targets = new Float32Array(count * 3);
  const w = 640;
  const h = 240;

  let points: Array<[number, number]> = [];

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Unified Google Translate standard sans-serif single-language brand mark
      ctx.font = '600 96px "Roboto", "Noto Sans SC", "Microsoft YaHei UI", sans-serif';
      ctx.fillText('知 域', w * 0.5, h * 0.5);

      const data = ctx.getImageData(0, 0, w, h).data;
      const step = 3;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const alpha = data[(y * w + x) * 4];
          if (alpha > 110) {
            points.push([x, y]);
          }
        }
      }
    }
  }

  // Deterministic seeded shuffle
  let rng = 4219;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  if (points.length === 0) {
    // Fallback geometric constellation ring
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      targets[i * 3] = Math.cos(a) * 2.2;
      targets[i * 3 + 1] = Math.sin(a) * 0.8;
      targets[i * 3 + 2] = 0;
    }
    return targets;
  }

  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = points[i];
    points[i] = points[j];
    points[j] = tmp;
  }

  for (let i = 0; i < count; i++) {
    const [px, py] = points[i % points.length];
    const nx = (px / w - 0.5) * 6.4;
    const ny = -(py / h - 0.5) * 2.4;
    targets[i * 3] = nx + (rand() - 0.5) * 0.025;
    targets[i * 3 + 1] = ny + (rand() - 0.5) * 0.025;
    targets[i * 3 + 2] = (rand() - 0.5) * 0.14;
  }

  return targets;
}

export class IntroParticles {
  public readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  private elapsed = 0;

  constructor(pixelRatio: number) {
    const starts = new Float32Array(PARTICLE_COUNT * 3);
    const targets = sampleWordmarkTargets(PARTICLE_COUNT);
    const disperses = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT);

    let rng = 9001;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const rStart = 5.5 + rand() * 8.5;
      starts[i * 3] = rStart * Math.sin(phi) * Math.cos(theta);
      starts[i * 3 + 1] = rStart * Math.cos(phi) * 0.65;
      starts[i * 3 + 2] = rStart * Math.sin(phi) * Math.sin(theta) - 2.0;

      const rEnd = 6.5 + rand() * 9.0;
      disperses[i * 3] = targets[i * 3] * 2.4 + Math.cos(theta) * rEnd * 0.5;
      disperses[i * 3 + 1] = targets[i * 3 + 1] * 2.4 + Math.sin(theta) * rEnd * 0.45;
      disperses[i * 3 + 2] = (rand() - 0.5) * 7.0;

      seeds[i] = rand();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(targets, 3));
    geo.setAttribute('aStart', new THREE.BufferAttribute(starts, 3));
    geo.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    geo.setAttribute('aDisperse', new THREE.BufferAttribute(disperses, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: INTRO_VERT,
      fragmentShader: INTRO_FRAG,
      uniforms: {
        uGather: { value: 0 },
        uDisperse: { value: 0 },
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uLightTheme: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  public setTheme(isLight: boolean): void {
    this.material.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
    this.material.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.material.needsUpdate = true;
  }

  public update(dt: number, gather: number, disperse: number): void {
    this.elapsed += dt;
    this.material.uniforms.uTime.value = this.elapsed;
    this.material.uniforms.uGather.value = gather;
    this.material.uniforms.uDisperse.value = disperse;
    this.points.visible = disperse < 0.995;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
