import * as THREE from 'three';
import { FLUID_QUALITY_CONFIG, type QualityTier } from '../app/quality';
import baseVert from './shaders/fluidBase.vert.glsl?raw';
import advectionFrag from './shaders/fluidAdvection.frag.glsl?raw';
import splatFrag from './shaders/fluidSplat.frag.glsl?raw';
import curlFrag from './shaders/fluidCurl.frag.glsl?raw';
import vorticityFrag from './shaders/fluidVorticity.frag.glsl?raw';
import divergenceFrag from './shaders/fluidDivergence.frag.glsl?raw';
import pressureFrag from './shaders/fluidPressure.frag.glsl?raw';
import gradientFrag from './shaders/fluidGradient.frag.glsl?raw';
import fbmFallbackFrag from './shaders/fluidFbmFallback.frag.glsl?raw';
import displayFrag from './shaders/fluidDisplay.frag.glsl?raw';

/**
 * 2D Stable Fluids simulation reimplemented using Three.js WebGLRenderTarget.
 * Algorithm adapted from Jos Stam's Stable Fluids and Pavel Dobryakov's
 * WebGL Fluid Simulation (MIT License).
 *
 * Automatically checks EXT_color_buffer_float / EXT_color_buffer_half_float;
 * falls back seamlessly to an FBM-noise-driven liquid mist when unsupported (Section 11.2).
 */

interface DoubleFBO {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  swap(): void;
  dispose(): void;
}

function createDoubleFBO(
  width: number,
  height: number,
  type: THREE.TextureDataType,
  filter: THREE.MagnificationTextureFilter
): DoubleFBO {
  const opts: THREE.RenderTargetOptions = {
    type,
    format: THREE.RGBAFormat,
    minFilter: filter as THREE.MinificationTextureFilter,
    magFilter: filter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  };
  let read = new THREE.WebGLRenderTarget(width, height, opts);
  let write = new THREE.WebGLRenderTarget(width, height, opts);
  return {
    get read() {
      return read;
    },
    get write() {
      return write;
    },
    swap() {
      const tmp = read;
      read = write;
      write = tmp;
    },
    dispose() {
      read.dispose();
      write.dispose();
    },
  };
}

export class FluidMist {
  private renderer: THREE.WebGLRenderer;
  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private quadMesh: THREE.Mesh;

  private useFloatFluid: boolean;
  private quality: QualityTier;
  private aspectRatio = 16 / 9;
  private pressureIterations = 20;

  private velocity: DoubleFBO | null = null;
  private dye: DoubleFBO | null = null;
  private curlRT: THREE.WebGLRenderTarget | null = null;
  private divergenceRT: THREE.WebGLRenderTarget | null = null;
  private pressure: DoubleFBO | null = null;
  private fallbackRT: THREE.WebGLRenderTarget | null = null;

  private advectionMat: THREE.ShaderMaterial;
  private splatMat: THREE.ShaderMaterial;
  private curlMat: THREE.ShaderMaterial;
  private vorticityMat: THREE.ShaderMaterial;
  private divergenceMat: THREE.ShaderMaterial;
  private pressureMat: THREE.ShaderMaterial;
  private gradientMat: THREE.ShaderMaterial;
  private fallbackMat: THREE.ShaderMaterial;

  public readonly displayMesh: THREE.Mesh;
  private displayMat: THREE.ShaderMaterial;

  private accentColor = new THREE.Color('#3DDC97');
  private targetAccentColor = new THREE.Color('#3DDC97');
  private isLightTheme = false;
  private domainTint = 0;
  private targetDomainTint = 0;
  private elapsed = 0;
  private autoSplatTimer = 0;
  private lastPointer = new THREE.Vector2(0.5, 0.5);
  private readonly simTexelTmp = new THREE.Vector2();
  private readonly dyeTexelTmp = new THREE.Vector2();

  constructor(renderer: THREE.WebGLRenderer, quality: QualityTier) {
    this.renderer = renderer;
    this.quality = quality;

    const gl = renderer.getContext();
    const hasFloat =
      Boolean(gl.getExtension('EXT_color_buffer_float')) ||
      Boolean(gl.getExtension('EXT_color_buffer_half_float'));
    this.useFloatFluid = hasFloat;

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    this.advectionMat = this.makeMat(advectionFrag, {
      uVelocity: { value: null },
      uSource: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
      dt: { value: 0.016 },
      dissipation: { value: 0.985 },
    });

    this.splatMat = this.makeMat(splatFrag, {
      uTarget: { value: null },
      aspectRatio: { value: this.aspectRatio },
      color: { value: new THREE.Vector3() },
      point: { value: new THREE.Vector2(0.5, 0.5) },
      radius: { value: 0.005 },
    });

    this.curlMat = this.makeMat(curlFrag, {
      uVelocity: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
    });

    this.vorticityMat = this.makeMat(vorticityFrag, {
      uVelocity: { value: null },
      uCurl: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
      curl: { value: 18.0 },
      dt: { value: 0.016 },
    });

    this.divergenceMat = this.makeMat(divergenceFrag, {
      uVelocity: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
    });

    this.pressureMat = this.makeMat(pressureFrag, {
      uPressure: { value: null },
      uDivergence: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
    });

    this.gradientMat = this.makeMat(gradientFrag, {
      uPressure: { value: null },
      uVelocity: { value: null },
      texelSize: { value: new THREE.Vector2(1 / 128, 1 / 128) },
    });

    this.fallbackMat = this.makeMat(fbmFallbackFrag, {
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color('#3DDC97') },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
      texelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
    });

    this.quadMesh = new THREE.Mesh(quadGeo, this.advectionMat);
    this.quadScene.add(this.quadMesh);

    this.displayMat = new THREE.ShaderMaterial({
      vertexShader: baseVert,
      fragmentShader: displayFrag,
      uniforms: {
        uDye: { value: null },
        uBaseColor: { value: new THREE.Color('#050608') },
        uAccentColor: { value: this.accentColor.clone() },
        uTime: { value: 0 },
        uLightTheme: { value: 0 },
        uDomainTint: { value: 0 },
        texelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      },
      depthWrite: false,
      depthTest: false,
    });

    this.displayMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.displayMat);
    this.displayMesh.frustumCulled = false;
    this.displayMesh.renderOrder = -100;

    this.allocateTargets(quality);
    this.seedAmbientSwirls();
  }

  private makeMat(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: baseVert,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
  }

  private allocateTargets(quality: QualityTier): void {
    this.disposeTargets();
    this.quality = quality;
    const cfg = FLUID_QUALITY_CONFIG[quality];
    this.pressureIterations = cfg.pressureIterations;

    if (!this.useFloatFluid) {
      this.fallbackRT = new THREE.WebGLRenderTarget(cfg.dyeRes, cfg.dyeRes, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
      this.displayMat.uniforms.uDye.value = this.fallbackRT.texture;
      return;
    }

    const simW = Math.round(cfg.simRes * Math.max(1, this.aspectRatio));
    const simH = cfg.simRes;
    const dyeW = Math.round(cfg.dyeRes * Math.max(1, this.aspectRatio));
    const dyeH = cfg.dyeRes;

    const rtType = THREE.HalfFloatType;
    this.velocity = createDoubleFBO(simW, simH, rtType, THREE.LinearFilter);
    this.dye = createDoubleFBO(dyeW, dyeH, rtType, THREE.LinearFilter);
    this.pressure = createDoubleFBO(simW, simH, rtType, THREE.NearestFilter);

    const singleOpts: THREE.RenderTargetOptions = {
      type: rtType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.curlRT = new THREE.WebGLRenderTarget(simW, simH, singleOpts);
    this.divergenceRT = new THREE.WebGLRenderTarget(simW, simH, singleOpts);

    this.displayMat.uniforms.uDye.value = this.dye.read.texture;
  }

  private disposeTargets(): void {
    this.velocity?.dispose();
    this.dye?.dispose();
    this.pressure?.dispose();
    this.curlRT?.dispose();
    this.divergenceRT?.dispose();
    this.fallbackRT?.dispose();
    this.velocity = null;
    this.dye = null;
    this.pressure = null;
    this.curlRT = null;
    this.divergenceRT = null;
    this.fallbackRT = null;
  }

  public setQuality(quality: QualityTier): void {
    if (this.quality === quality && (this.dye || this.fallbackRT)) return;
    this.allocateTargets(quality);
    this.seedAmbientSwirls();
  }

  public rebuildAfterContextRestore(): void {
    this.allocateTargets(this.quality);
    this.seedAmbientSwirls();
  }

  public setSize(width: number, height: number): void {
    this.aspectRatio = Math.max(0.5, width / Math.max(1, height));
    this.splatMat.uniforms.aspectRatio.value = this.aspectRatio;
  }

  public setTheme(isLight: boolean): void {
    this.isLightTheme = isLight;
    this.displayMat.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
    this.displayMat.uniforms.uBaseColor.value.set(isLight ? '#F2EFE7' : '#050608');
  }

  public setAccentColor(hex: string): void {
    this.targetAccentColor.set(hex);
  }

  public setDomainTint(v: number): void {
    this.targetDomainTint = v;
  }

  public getDyeTexture(): THREE.Texture {
    if (this.useFloatFluid && this.dye) {
      return this.dye.read.texture;
    }
    return this.fallbackRT!.texture;
  }

  /**
   * Injects velocity + muted domain dye (saturation -35%, brightness 0.25 — Section 3.2)
   */
  public splat(
    normX: number,
    normY: number,
    dx: number,
    dy: number,
    hexColor?: string,
    strength = 1.0,
    radius = 0.18
  ): void {
    this.lastPointer.set(normX, normY);
    if (!this.useFloatFluid || !this.velocity || !this.dye) return;

    const c = new THREE.Color(hexColor ?? this.targetAccentColor);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s * 0.65, hsl.l);
    const lumFactor = (this.isLightTheme ? 0.32 : 0.25) * strength;

    const prevTarget = this.renderer.getRenderTarget();
    const gaussRadius = radius * radius * 0.12;

    // Velocity splat
    this.quadMesh.material = this.splatMat;
    this.splatMat.uniforms.uTarget.value = this.velocity.read.texture;
    this.splatMat.uniforms.point.value.set(normX, normY);
    this.splatMat.uniforms.color.value.set(dx * 5.2, dy * 5.2, 0);
    this.splatMat.uniforms.radius.value = gaussRadius;
    this.renderer.setRenderTarget(this.velocity.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.velocity.swap();

    // Dye splat
    this.splatMat.uniforms.uTarget.value = this.dye.read.texture;
    this.splatMat.uniforms.color.value.set(c.r * lumFactor, c.g * lumFactor, c.b * lumFactor);
    this.splatMat.uniforms.radius.value = gaussRadius * 1.45;
    this.renderer.setRenderTarget(this.dye.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.dye.swap();

    this.renderer.setRenderTarget(prevTarget);
    this.displayMat.uniforms.uDye.value = this.dye.read.texture;
  }

  private seedAmbientSwirls(): void {
    const seeds: Array<[number, number, number, number, string]> = [
      [0.32, 0.54, 18, 12, '#3DDC97'],
      [0.68, 0.44, -16, 14, '#4CC9F0'],
      [0.48, 0.36, 10, -14, '#7B8CFF'],
      [0.58, 0.66, -12, -10, '#FFB547'],
    ];
    for (const [x, y, dx, dy, col] of seeds) {
      this.splat(x, y, dx, dy, col, 1.35, 0.24);
    }
  }

  public update(dt: number, allowInject: boolean): void {
    const clampedDt = Math.min(dt, 0.033);
    this.elapsed += clampedDt;

    this.accentColor.lerp(this.targetAccentColor, 1 - Math.exp(-clampedDt * 3.0));
    this.domainTint += (this.targetDomainTint - this.domainTint) * (1 - Math.exp(-clampedDt * 3.5));

    this.displayMat.uniforms.uTime.value = this.elapsed;
    this.displayMat.uniforms.uAccentColor.value.copy(this.accentColor);
    this.displayMat.uniforms.uDomainTint.value = this.domainTint;

    // Gentle periodic ambient disturbance every 6 seconds (Section 3.2)
    if (allowInject) {
      this.autoSplatTimer += clampedDt;
      if (this.autoSplatTimer >= 6.0) {
        this.autoSplatTimer = 0;
        const angle = this.elapsed * 0.73;
        const x = 0.22 + ((Math.sin(angle * 1.3) * 0.5 + 0.5) * 0.56);
        const y = 0.24 + ((Math.cos(angle * 0.9) * 0.5 + 0.5) * 0.52);
        const dx = Math.cos(angle) * 14;
        const dy = Math.sin(angle) * 14;
        this.splat(x, y, dx, dy, undefined, 0.42, 0.15);
      }
    }

    const prevTarget = this.renderer.getRenderTarget();

    if (!this.useFloatFluid && this.fallbackRT) {
      this.quadMesh.material = this.fallbackMat;
      this.fallbackMat.uniforms.uTime.value = this.elapsed;
      this.fallbackMat.uniforms.uAccent.value.copy(this.accentColor);
      this.fallbackMat.uniforms.uPointer.value.copy(this.lastPointer);
      this.renderer.setRenderTarget(this.fallbackRT);
      this.renderer.render(this.quadScene, this.quadCamera);
      this.renderer.setRenderTarget(prevTarget);
      this.displayMat.uniforms.uDye.value = this.fallbackRT.texture;
      return;
    }

    if (!this.velocity || !this.dye || !this.pressure || !this.curlRT || !this.divergenceRT) {
      return;
    }

    const simTexel = this.simTexelTmp.set(1 / this.velocity.read.width, 1 / this.velocity.read.height);
    const dyeTexel = this.dyeTexelTmp.set(1 / this.dye.read.width, 1 / this.dye.read.height);

    // 1. Curl
    this.quadMesh.material = this.curlMat;
    this.curlMat.uniforms.texelSize.value.copy(simTexel);
    this.curlMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.renderer.setRenderTarget(this.curlRT);
    this.renderer.render(this.quadScene, this.quadCamera);

    // 2. Vorticity confinement (curl = 18)
    this.quadMesh.material = this.vorticityMat;
    this.vorticityMat.uniforms.texelSize.value.copy(simTexel);
    this.vorticityMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.vorticityMat.uniforms.uCurl.value = this.curlRT.texture;
    this.vorticityMat.uniforms.dt.value = clampedDt;
    this.renderer.setRenderTarget(this.velocity.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.velocity.swap();

    // 3. Divergence
    this.quadMesh.material = this.divergenceMat;
    this.divergenceMat.uniforms.texelSize.value.copy(simTexel);
    this.divergenceMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.renderer.setRenderTarget(this.divergenceRT);
    this.renderer.render(this.quadScene, this.quadCamera);

    // 4. Pressure Jacobi iterations
    this.quadMesh.material = this.pressureMat;
    this.pressureMat.uniforms.texelSize.value.copy(simTexel);
    this.pressureMat.uniforms.uDivergence.value = this.divergenceRT.texture;
    for (let i = 0; i < this.pressureIterations; i++) {
      this.pressureMat.uniforms.uPressure.value = this.pressure.read.texture;
      this.renderer.setRenderTarget(this.pressure.write);
      this.renderer.render(this.quadScene, this.quadCamera);
      this.pressure.swap();
    }

    // 5. Gradient subtraction
    this.quadMesh.material = this.gradientMat;
    this.gradientMat.uniforms.texelSize.value.copy(simTexel);
    this.gradientMat.uniforms.uPressure.value = this.pressure.read.texture;
    this.gradientMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.renderer.setRenderTarget(this.velocity.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.velocity.swap();

    // 6. Velocity advection
    this.quadMesh.material = this.advectionMat;
    this.advectionMat.uniforms.texelSize.value.copy(simTexel);
    this.advectionMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uSource.value = this.velocity.read.texture;
    this.advectionMat.uniforms.dt.value = clampedDt;
    this.advectionMat.uniforms.dissipation.value = 0.982;
    this.renderer.setRenderTarget(this.velocity.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.velocity.swap();

    // 7. Dye advection (dissipation = 0.985)
    this.advectionMat.uniforms.texelSize.value.copy(dyeTexel);
    this.advectionMat.uniforms.uVelocity.value = this.velocity.read.texture;
    this.advectionMat.uniforms.uSource.value = this.dye.read.texture;
    this.advectionMat.uniforms.dissipation.value = 0.985;
    this.renderer.setRenderTarget(this.dye.write);
    this.renderer.render(this.quadScene, this.quadCamera);
    this.dye.swap();

    this.renderer.setRenderTarget(prevTarget);
    this.displayMat.uniforms.uDye.value = this.dye.read.texture;
  }

  public dispose(): void {
    this.disposeTargets();
    this.advectionMat.dispose();
    this.splatMat.dispose();
    this.curlMat.dispose();
    this.vorticityMat.dispose();
    this.divergenceMat.dispose();
    this.pressureMat.dispose();
    this.gradientMat.dispose();
    this.fallbackMat.dispose();
    this.displayMat.dispose();
    this.quadMesh.geometry.dispose();
    this.displayMesh.geometry.dispose();
  }
}
