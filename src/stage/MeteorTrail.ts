import * as THREE from 'three';

const RIBBON_MAX_POINTS = 56;
const SPARK_POOL_SIZE = 220;

const RIBBON_VERT = `
attribute float aProgress;
attribute float aAcross;
attribute float aAlpha;
varying float vProgress;
varying float vAcross;
varying float vAlpha;

void main() {
  vProgress = aProgress;
  vAcross = aAcross;
  vAlpha = aAlpha;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RIBBON_FRAG = `
precision highp float;
varying float vProgress;
varying float vAcross;
varying float vAlpha;

uniform vec3 uAccent;
uniform vec3 uSecondary;
uniform float uTime;
uniform float uLightTheme;
uniform float uOpacity;

void main() {
  float d = abs(vAcross);
  if (d > 1.0 || vAlpha <= 0.001) discard;

  // Razor-fine luminous shooting-star needle core + silky atmospheric sheath
  float headFade = smoothstep(0.0, 0.035, vProgress);
  float tailFade = pow(max(0.0, 1.0 - vProgress), 1.65);
  float shimmer = 0.92 + 0.08 * sin(vProgress * 22.0 - uTime * 9.0);

  float core = exp(-d * d * 48.0) * pow(max(0.0, 1.0 - vProgress), 1.15);
  float innerGlow = exp(-d * d * 12.0) * tailFade * 0.56;
  float outerMist = exp(-d * d * 3.8) * pow(max(0.0, 1.0 - vProgress), 2.1) * 0.22;

  float energy = (core * 1.45 + innerGlow + outerMist) * vAlpha * shimmer * uOpacity;
  // Slightly soften the very leading tip so it merges seamlessly with the comet star head
  energy *= mix(0.72, 1.0, headFade);

  if (uLightTheme > 0.5) {
    vec3 inkCore = mix(uAccent * 0.65, vec3(0.10, 0.14, 0.16), 0.38);
    vec3 inkHalo = mix(uAccent * 0.85, vec3(0.32, 0.45, 0.42), 0.4);
    vec3 col = mix(inkHalo, inkCore, clamp(core * 1.35, 0.0, 1.0));
    float alpha = clamp((core * 0.68 + innerGlow * 0.42 + outerMist * 0.24) * vAlpha * uOpacity, 0.0, 0.72);
    gl_FragColor = vec4(col, alpha);
  } else {
    // Active Theory inspired cool luminous silk-meteor palette: pure white-hot needle -> icy cyan/domain aura
    vec3 coreCol = mix(uAccent, vec3(0.98, 0.995, 1.0), 0.84);
    vec3 sheathCol = mix(uAccent, uSecondary, clamp(vProgress * 0.85 + 0.15, 0.0, 1.0));
    vec3 col = mix(sheathCol, coreCol, clamp(core * 1.25, 0.0, 1.0));
    // Boost core slightly above Bloom threshold (0.75) for a subtle, razor-clean optical gleam
    col *= (1.0 + core * 0.55);
    gl_FragColor = vec4(col * energy, clamp(energy, 0.0, 1.0));
  }
}
`;

const HEAD_VERT = `
uniform float uPixelRatio;
uniform float uSize;

void main() {
  gl_PointSize = uSize * uPixelRatio;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const HEAD_FRAG = `
precision highp float;
uniform vec3 uAccent;
uniform float uIntensity;
uniform float uLightTheme;

void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  if (r > 0.5 || uIntensity <= 0.005) discard;

  // Delicate pinpoint star core + subtle 4-way optical diamond diffraction glint
  float core = exp(-r * r * 95.0);
  float halo = exp(-r * r * 14.0) * 0.42;
  float crossH = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 8.5) * 0.48;
  float crossV = exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 8.5) * 0.48;
  float glint = (core * 1.65 + halo + crossH + crossV) * uIntensity;

  if (uLightTheme > 0.5) {
    vec3 col = mix(uAccent * 0.7, vec3(0.12, 0.16, 0.18), 0.35);
    gl_FragColor = vec4(col, clamp(glint * 0.52, 0.0, 0.72));
  } else {
    vec3 col = mix(uAccent, vec3(1.0, 0.995, 0.98), clamp(core * 1.3 + 0.35, 0.0, 1.0));
    gl_FragColor = vec4(col * glint * 1.25, clamp(glint, 0.0, 1.0));
  }
}
`;

const SPARK_VERT = `
attribute float aLife;
attribute float aSize;
attribute float aSeed;
attribute vec3 aColor;

varying float vLife;
varying float vSeed;
varying vec3 vColor;

uniform float uPixelRatio;
uniform float uTime;

void main() {
  vLife = aLife;
  vSeed = aSeed;
  vColor = aColor;
  float twinkle = 0.72 + 0.28 * sin(uTime * (8.0 + aSeed * 10.0) + aSeed * 31.4);
  gl_PointSize = max(1.0, aSize * uPixelRatio * (0.45 + 0.55 * aLife) * twinkle);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SPARK_FRAG = `
precision highp float;
varying float vLife;
varying float vSeed;
varying vec3 vColor;

uniform float uLightTheme;
uniform float uOpacity;

void main() {
  if (vLife <= 0.005) discard;
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  if (r > 0.5) discard;

  // Crisp pinprick star spark (soft gaussian dot + tiny diamond glint)
  float dotCore = exp(-r * r * 36.0);
  float starCross = (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 9.0) +
                     exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 9.0)) * 0.32;
  float shape = dotCore + starCross;
  float alpha = shape * pow(vLife, 1.35) * uOpacity;

  if (uLightTheme > 0.5) {
    vec3 col = mix(vColor * 0.65, vec3(0.14, 0.16, 0.2), 0.35);
    gl_FragColor = vec4(col, clamp(alpha * 0.58, 0.0, 0.72));
  } else {
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), clamp(dotCore * 0.85, 0.0, 1.0));
    gl_FragColor = vec4(col * alpha * 1.35, clamp(alpha, 0.0, 1.0));
  }
}
`;

interface TrailSample {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  widthScale: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  seed: number;
  color: THREE.Color;
}

/**
 * Active Theory inspired GPU Meteor Cursor Light:
 * - Razor-fine tapered luminous shooting-star ribbon with smooth Catmull-Rom-like width tapering
 * - Pinpoint 4-way diamond comet head that softly blooms only while gliding
 * - Gossamer micro-stardust sparks trailing along fast sweeps & crystal collision impacts
 */
export class MeteorTrail {
  public readonly group = new THREE.Group();

  private readonly ribbonMesh: THREE.Mesh;
  private readonly ribbonGeo: THREE.BufferGeometry;
  private readonly ribbonMat: THREE.ShaderMaterial;
  private readonly ribbonPos: Float32Array;
  private readonly ribbonProgress: Float32Array;
  private readonly ribbonAcross: Float32Array;
  private readonly ribbonAlpha: Float32Array;

  private readonly headPoints: THREE.Points;
  private readonly headGeo: THREE.BufferGeometry;
  private readonly headMat: THREE.ShaderMaterial;
  private readonly headPos = new Float32Array(3);

  private readonly sparkPoints: THREE.Points;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.ShaderMaterial;
  private readonly sparkPos: Float32Array;
  private readonly sparkLife: Float32Array;
  private readonly sparkSize: Float32Array;
  private readonly sparkSeed: Float32Array;
  private readonly sparkColor: Float32Array;
  private readonly sparks: SparkParticle[] = [];
  private sparkCursor = 0;

  private readonly samples: TrailSample[] = [];
  private viewportW = 1440;
  private viewportH = 900;
  private accentColor = new THREE.Color('#3DDC97');
  private targetAccent = new THREE.Color('#3DDC97');
  private secondaryColor = new THREE.Color('#6CE5FF');
  private elapsed = 0;

  private pointerActive = false;
  private rawX = 0;
  private rawY = 0;
  private headX = 0;
  private headY = 0;
  private prevHeadX = 0;
  private prevHeadY = 0;
  private smoothSpeed = 0;
  private sparkEmitAccum = 0;
  private lastSampleX = 0;
  private lastSampleY = 0;
  private rngState = 1337;

  constructor(width: number, height: number, pixelRatio: number) {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);

    // 1) Tapered shooting-star ribbon geometry (triangle strip built as indexed triangles)
    const maxVerts = RIBBON_MAX_POINTS * 2;
    this.ribbonPos = new Float32Array(maxVerts * 3);
    this.ribbonProgress = new Float32Array(maxVerts);
    this.ribbonAcross = new Float32Array(maxVerts);
    this.ribbonAlpha = new Float32Array(maxVerts);

    const indices: number[] = [];
    for (let i = 0; i < RIBBON_MAX_POINTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.ribbonGeo = new THREE.BufferGeometry();
    this.ribbonGeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPos, 3));
    this.ribbonGeo.setAttribute('aProgress', new THREE.BufferAttribute(this.ribbonProgress, 1));
    this.ribbonGeo.setAttribute('aAcross', new THREE.BufferAttribute(this.ribbonAcross, 1));
    this.ribbonGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.ribbonAlpha, 1));
    this.ribbonGeo.setIndex(indices);
    this.ribbonGeo.setDrawRange(0, 0);

    this.ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      uniforms: {
        uAccent: { value: this.accentColor.clone() },
        uSecondary: { value: this.secondaryColor.clone() },
        uTime: { value: 0 },
        uLightTheme: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.renderOrder = 80;
    this.group.add(this.ribbonMesh);

    // 2) Pinpoint luminous comet star-head
    this.headGeo = new THREE.BufferGeometry();
    this.headGeo.setAttribute('position', new THREE.BufferAttribute(this.headPos, 3));
    this.headMat = new THREE.ShaderMaterial({
      vertexShader: HEAD_VERT,
      fragmentShader: HEAD_FRAG,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uSize: { value: 26.0 },
        uAccent: { value: this.accentColor.clone() },
        uIntensity: { value: 0 },
        uLightTheme: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.headPoints = new THREE.Points(this.headGeo, this.headMat);
    this.headPoints.frustumCulled = false;
    this.headPoints.renderOrder = 82;
    this.group.add(this.headPoints);

    // 3) Gossamer micro-stardust spark pool
    this.sparkPos = new Float32Array(SPARK_POOL_SIZE * 3);
    this.sparkLife = new Float32Array(SPARK_POOL_SIZE);
    this.sparkSize = new Float32Array(SPARK_POOL_SIZE);
    this.sparkSeed = new Float32Array(SPARK_POOL_SIZE);
    this.sparkColor = new Float32Array(SPARK_POOL_SIZE * 3);

    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      this.sparks.push({
        x: -9,
        y: -9,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.6,
        size: 2.0,
        seed: this.rand(),
        color: new THREE.Color('#3DDC97'),
      });
      this.sparkPos[i * 3] = -9;
      this.sparkPos[i * 3 + 1] = -9;
    }

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(this.sparkLife, 1));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSize, 1));
    this.sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(this.sparkSeed, 1));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sparkColor, 3));

    this.sparkMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
        uLightTheme: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.renderOrder = 81;
    this.group.add(this.sparkPoints);
  }

  private rand(): number {
    // Fast deterministic LCG so frame jitter never stalls GC
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  public setSize(width: number, height: number, pixelRatio: number): void {
    this.viewportW = Math.max(1, width);
    this.viewportH = Math.max(1, height);
    this.headMat.uniforms.uPixelRatio.value = pixelRatio;
    this.sparkMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  public setAccentColor(hex: string): void {
    this.targetAccent.set(hex);
  }

  public setTheme(isLight: boolean): void {
    const blend = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;

    this.ribbonMat.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
    this.ribbonMat.blending = blend;
    this.ribbonMat.needsUpdate = true;

    this.headMat.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
    this.headMat.blending = blend;
    this.headMat.needsUpdate = true;

    this.sparkMat.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
    this.sparkMat.blending = blend;
    this.sparkMat.needsUpdate = true;
  }

  /**
   * Feeds normalized screen coordinates (nx ∈ [0,1], ny ∈ [0,1] bottom-up) from pointermove.
   */
  public onPointerMove(nx: number, ny: number): void {
    const ndcX = nx * 2 - 1;
    const ndcY = ny * 2 - 1;
    if (!this.pointerActive) {
      this.pointerActive = true;
      this.rawX = ndcX;
      this.rawY = ndcY;
      this.headX = ndcX;
      this.headY = ndcY;
      this.prevHeadX = ndcX;
      this.prevHeadY = ndcY;
      this.lastSampleX = ndcX;
      this.lastSampleY = ndcY;
      return;
    }
    this.rawX = ndcX;
    this.rawY = ndcY;
  }

  /**
   * Emits a delicate starburst of crystalline micro-sparks at an NDC position (e.g. crystal collision).
   */
  public emitBurst(ndcX: number, ndcY: number, hexColor: string, count = 14): void {
    const aspect = this.viewportW / Math.max(1, this.viewportH);
    const col = new THREE.Color(hexColor);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (this.rand() - 0.5) * 0.45;
      const speed = 0.08 + this.rand() * 0.24;
      this.spawnSpark(
        ndcX + (this.rand() - 0.5) * 0.015,
        ndcY + (this.rand() - 0.5) * 0.015,
        (Math.cos(angle) * speed) / aspect,
        Math.sin(angle) * speed,
        0.45 + this.rand() * 0.45,
        2.0 + this.rand() * 2.8,
        col
      );
    }
  }

  private spawnSpark(
    x: number,
    y: number,
    vx: number,
    vy: number,
    maxLife: number,
    size: number,
    color: THREE.Color
  ): void {
    const s = this.sparks[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
    s.x = x;
    s.y = y;
    s.vx = vx;
    s.vy = vy;
    s.life = 1.0;
    s.maxLife = maxLife;
    s.size = size;
    s.seed = this.rand();
    s.color.copy(color);
  }

  public update(dt: number, enabled: boolean): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    this.accentColor.lerp(this.targetAccent, 1 - Math.exp(-clampedDt * 4.5));
    // Cool celestial complementary highlight for subtle meteor tail color shift
    const hsl = { h: 0, s: 0, l: 0 };
    this.accentColor.getHSL(hsl);
    this.secondaryColor.setHSL((hsl.h + 0.07) % 1, Math.min(1, hsl.s * 0.95), Math.min(0.82, hsl.l + 0.12));

    this.ribbonMat.uniforms.uTime.value = this.elapsed;
    this.ribbonMat.uniforms.uAccent.value.copy(this.accentColor);
    this.ribbonMat.uniforms.uSecondary.value.copy(this.secondaryColor);
    this.ribbonMat.uniforms.uOpacity.value = enabled ? 1.0 : 0.0;
    this.headMat.uniforms.uAccent.value.copy(this.accentColor);
    this.sparkMat.uniforms.uTime.value = this.elapsed;
    this.sparkMat.uniforms.uOpacity.value = enabled ? 1.0 : 0.0;

    if (!enabled) {
      this.samples.length = 0;
      this.ribbonGeo.setDrawRange(0, 0);
      this.headMat.uniforms.uIntensity.value = 0;
      return;
    }

    const aspect = this.viewportW / Math.max(1, this.viewportH);

    // 1) Crisp responsive comet head tightly locked to cursor dot so there is zero visual gap
    if (this.pointerActive) {
      const follow = 1 - Math.exp(-clampedDt * 68.0);
      this.prevHeadX = this.headX;
      this.prevHeadY = this.headY;
      this.headX += (this.rawX - this.headX) * follow;
      this.headY += (this.rawY - this.headY) * follow;

      const dx = (this.headX - this.prevHeadX) * aspect;
      const dy = this.headY - this.prevHeadY;
      const stepDist = Math.hypot(dx, dy);
      const instSpeed = stepDist / Math.max(0.004, clampedDt);
      this.smoothSpeed += (instSpeed - this.smoothSpeed) * (1 - Math.exp(-clampedDt * 14.0));

      // Sub-sample long fast sweeps so high-velocity meteor arcs stay glass-smooth
      const segDx = (this.headX - this.lastSampleX) * aspect;
      const segDy = this.headY - this.lastSampleY;
      const segDist = Math.hypot(segDx, segDy);

      if (segDist > 0.0045) {
        const subSteps = Math.min(4, Math.max(1, Math.ceil(segDist / 0.026)));
        const widthScale = THREE.MathUtils.clamp(0.55 + this.smoothSpeed * 0.45, 0.55, 1.35);
        for (let k = 1; k <= subSteps; k++) {
          const frac = k / subSteps;
          const sx = THREE.MathUtils.lerp(this.lastSampleX, this.headX, frac);
          const sy = THREE.MathUtils.lerp(this.lastSampleY, this.headY, frac);
          this.samples.unshift({
            x: sx,
            y: sy,
            age: 0,
            maxAge: 0.38,
            widthScale,
          });
        }
        this.lastSampleX = this.headX;
        this.lastSampleY = this.headY;

        // Emit gossamer micro-stardust along the wake proportional to distance traveled
        this.sparkEmitAccum += segDist * 34.0;
        const moveVx = (dx / Math.max(0.006, clampedDt)) / aspect;
        const moveVy = dy / Math.max(0.006, clampedDt);
        const perpX = -dy / Math.max(0.001, stepDist);
        const perpY = dx / Math.max(0.001, stepDist);

        while (this.sparkEmitAccum >= 1.0) {
          this.sparkEmitAccum -= 1.0;
          const jitter = (this.rand() - 0.5) * 0.014;
          const lateral = (this.rand() - 0.5) * 0.095;
          const sparkCol = this.rand() > 0.35 ? this.accentColor : this.secondaryColor;
          this.spawnSpark(
            this.headX + (perpX * jitter) / aspect,
            this.headY + perpY * jitter,
            moveVx * 0.07 + (perpX * lateral) / aspect,
            moveVy * 0.07 + perpY * lateral - 0.015,
            0.45 + this.rand() * 0.5,
            1.6 + this.rand() * 2.3,
            sparkCol
          );
        }
      }
    }

    // 2) Age and prune expired ribbon samples
    for (let i = this.samples.length - 1; i >= 0; i--) {
      this.samples[i].age += clampedDt;
      if (this.samples[i].age >= this.samples[i].maxAge || i >= RIBBON_MAX_POINTS) {
        this.samples.splice(i, 1);
      }
    }

    // 3) Build tapered GPU triangle-strip ribbon in NDC with pixel-exact width
    const count = Math.min(this.samples.length, RIBBON_MAX_POINTS);
    if (count >= 2) {
      // Base max half-width = ~9px (razor-sharp luminous core inside is ~1.8px!)
      const baseHalfWidthY = (18.0 / Math.max(360, this.viewportH));

      for (let i = 0; i < count; i++) {
        const cur = this.samples[i];
        const prev = this.samples[Math.max(0, i - 1)];
        const next = this.samples[Math.min(count - 1, i + 1)];

        // Aspect-corrected tangent so ribbon thickness is uniform horizontally & vertically
        let tx = (next.x - prev.x) * aspect;
        let ty = next.y - prev.y;
        const len = Math.hypot(tx, ty);
        if (len > 1e-5) {
          tx /= len;
          ty /= len;
        } else {
          tx = 1;
          ty = 0;
        }

        // Perpendicular normal in aspect-corrected space -> convert back to NDC
        const nxNdc = -ty / aspect;
        const nyNdc = tx;

        const progress = i / (count - 1);
        const ageAlpha = Math.max(0, 1 - cur.age / cur.maxAge);
        // Taper gracefully from sharp meteor head to whisper-thin tail filament
        const taper = Math.pow(Math.max(0, 1 - progress), 0.72) * (0.25 + 0.75 * ageAlpha);
        const halfW = baseHalfWidthY * cur.widthScale * taper;

        const v0 = i * 2;
        const v1 = v0 + 1;

        this.ribbonPos[v0 * 3] = cur.x + nxNdc * halfW;
        this.ribbonPos[v0 * 3 + 1] = cur.y + nyNdc * halfW;
        this.ribbonPos[v0 * 3 + 2] = 0;

        this.ribbonPos[v1 * 3] = cur.x - nxNdc * halfW;
        this.ribbonPos[v1 * 3 + 1] = cur.y - nyNdc * halfW;
        this.ribbonPos[v1 * 3 + 2] = 0;

        this.ribbonProgress[v0] = progress;
        this.ribbonProgress[v1] = progress;
        this.ribbonAcross[v0] = -1;
        this.ribbonAcross[v1] = 1;

        const alpha = ageAlpha * Math.min(1, 0.35 + this.smoothSpeed * 1.15);
        this.ribbonAlpha[v0] = alpha;
        this.ribbonAlpha[v1] = alpha;
      }

      (this.ribbonGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.ribbonGeo.getAttribute('aProgress') as THREE.BufferAttribute).needsUpdate = true;
      (this.ribbonGeo.getAttribute('aAcross') as THREE.BufferAttribute).needsUpdate = true;
      (this.ribbonGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      this.ribbonGeo.setDrawRange(0, (count - 1) * 6);
    } else {
      this.ribbonGeo.setDrawRange(0, 0);
    }

    // 4) Update comet pinpoint head (glows gracefully while moving, vanishes calmly at rest)
    this.headPos[0] = this.headX;
    this.headPos[1] = this.headY;
    this.headPos[2] = 0;
    (this.headGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    const headIntensity = this.pointerActive
      ? THREE.MathUtils.clamp((this.smoothSpeed - 0.04) * 1.35, 0, 1)
      : 0;
    this.headMat.uniforms.uIntensity.value = headIntensity;
    this.headMat.uniforms.uSize.value = 18.0 + headIntensity * 14.0;

    // 5) Integrate micro-stardust sparks with silky drag
    const sparkDrag = Math.exp(-clampedDt * 2.8);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const s = this.sparks[i];
      if (s.life > 0) {
        s.life = Math.max(0, s.life - clampedDt / s.maxLife);
        s.vx *= sparkDrag;
        s.vy *= sparkDrag;
        s.x += s.vx * clampedDt;
        s.y += s.vy * clampedDt;
      }
      this.sparkPos[i * 3] = s.x;
      this.sparkPos[i * 3 + 1] = s.y;
      this.sparkPos[i * 3 + 2] = 0;
      this.sparkLife[i] = s.life;
      this.sparkSize[i] = s.size;
      this.sparkSeed[i] = s.seed;
      this.sparkColor[i * 3] = s.color.r;
      this.sparkColor[i * 3 + 1] = s.color.g;
      this.sparkColor[i * 3 + 2] = s.color.b;
    }

    (this.sparkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aLife') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.ribbonGeo.dispose();
    this.ribbonMat.dispose();
    this.headGeo.dispose();
    this.headMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
