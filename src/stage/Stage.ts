import * as THREE from 'three';
import type { StageDirective, StageSceneKind } from '../app/router';
import {
  detectInitialQuality,
  FLUID_QUALITY_CONFIG,
  QualityMonitor,
  stepDownQuality,
  type QualityPreference,
  type QualityTier,
} from '../app/quality';
import { FluidMist } from './FluidMist';
import {
  CrystalSea,
  type CrystalCollisionEvent,
  type CrystalScreenProjection,
  type CrystalStarInput,
} from './Crystals';
import { IntroParticles } from './IntroParticles';
import { MeteorTrail } from './MeteorTrail';
import { CameraDirector } from './CameraDirector';
import { PostFxPipeline } from './postfx';
import { soundEngine } from '../audio/SoundEngine';

export interface StageCallbacks {
  onHoverStar: (starId: string | null) => void;
  onSelectStar: (starId: string) => void;
  onProjectLabels: (projections: CrystalScreenProjection[]) => void;
  onQualityResolved: (tier: QualityTier) => void;
}

/**
 * Single full-screen WebGL2 Stage owning Three.js renderer, FluidMist,
 * recursive CrystalSea Constellation Network, IntroParticles, CameraDirector,
 * and PostFxPipeline.
 */
export class Stage {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly director: CameraDirector;
  private readonly fluid: FluidMist;
  private readonly crystals: CrystalSea;
  private readonly meteorTrail: MeteorTrail;
  private introParticles: IntroParticles | null;
  private readonly postfx: PostFxPipeline;
  private readonly qualityMonitor = new QualityMonitor();
  private readonly callbacks: StageCallbacks;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);

  private starColorMap = new Map<string, string>();
  private starIndexMap = new Map<string, number>();

  private sceneKind: StageSceneKind = 'sea';
  private focused = false;
  private reducedMotion = false;
  private qualityPref: QualityPreference = 'auto';
  private currentQuality: QualityTier = 'high';

  private introGather = 0;
  private introDisperse = 0;
  private introDone = false;

  private rafId = 0;
  private lastFrameMs = 0;
  private lastRenderMs = 0;
  private elapsed = 0;
  private disposed = false;
  private contextLost = false;

  private isPointerDown = false;
  private dragMoved = false;
  private grabbedStarId: string | null = null;
  private isDraggingCrystal = false;
  private readonly dragPlane = new THREE.Plane();
  private readonly dragIntersect = new THREE.Vector3();
  private readonly projTmp = new THREE.Vector3();
  private readonly camNormalTmp = new THREE.Vector3();
  private downX = 0;
  private downY = 0;
  private prevX = 0;
  private prevY = 0;
  private lastHoveredId: string | null = null;
  private lastFluidX = 0.5;
  private lastFluidY = 0.5;
  private lastSweepNdcX = 0;
  private lastSweepNdcY = 0;
  private hasSweepSample = false;

  private viewportW = 1280;
  private viewportH = 720;

  constructor(
    canvas: HTMLCanvasElement,
    initialStars: CrystalStarInput[],
    callbacks: StageCallbacks
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.syncStarLookups(initialStars);

    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });

    const detected = detectInitialQuality(this.renderer.getContext());
    this.currentQuality = detected;
    callbacks.onQualityResolved(detected);

    const dpr = Math.min(window.devicePixelRatio || 1, FLUID_QUALITY_CONFIG[detected].dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.renderer.setClearColor('#050608', 1);

    this.scene = new THREE.Scene();
    this.director = new CameraDirector(this.viewportW / Math.max(1, this.viewportH));

    this.fluid = new FluidMist(this.renderer, detected);
    this.fluid.setSize(this.viewportW, this.viewportH);
    this.scene.add(this.fluid.displayMesh);

    this.crystals = new CrystalSea(
      initialStars,
      this.fluid.getDyeTexture(),
      dpr,
      this.handleCrystalCollision
    );
    this.scene.add(this.crystals.root);

    this.meteorTrail = new MeteorTrail(this.viewportW, this.viewportH, dpr);
    this.scene.add(this.meteorTrail.group);

    this.introParticles = new IntroParticles(dpr);
    this.scene.add(this.introParticles.points);

    this.postfx = new PostFxPipeline(this.renderer, this.scene, this.director.camera);
    this.postfx.setSize(this.viewportW, this.viewportH);

    this.bindEvents();
    this.lastFrameMs = performance.now();
    this.qualityMonitor.reset(this.lastFrameMs);
    this.loop(this.lastFrameMs);
  }

  private syncStarLookups(stars: CrystalStarInput[]): void {
    this.starColorMap.clear();
    this.starIndexMap.clear();
    for (const s of stars) {
      this.starColorMap.set(s.id, s.color);
      this.starIndexMap.set(s.id, s.index);
    }
  }

  public precompile(): void {
    try {
      this.renderer.compile(this.scene, this.director.camera);
    } catch {
      // Safe fallback
    }
  }

  public setIntroProgress(gather: number, disperse: number, done: boolean): void {
    this.introGather = gather;
    this.introDisperse = disperse;
    this.introDone = done;
    this.director.setIntroPullback(done ? 1 : disperse);
    if (done && this.introParticles) {
      this.scene.remove(this.introParticles.points);
      this.introParticles.dispose();
      this.introParticles = null;
    }
  }

  public setDirective(directive: StageDirective, accentHex?: string): void {
    this.sceneKind = directive.sceneKind;
    this.focused = directive.focused;
    this.director.setMode(directive.sceneKind, directive.focused);
    if (accentHex) {
      this.fluid.setAccentColor(accentHex);
      this.meteorTrail.setAccentColor(accentHex);
    }
    if (directive.sceneKind !== 'sea') {
      this.lastHoveredId = null;
      this.crystals.setHoveredStar(null);
      this.callbacks.onHoverStar(null);
    }
  }

  public setTheme(isLight: boolean): void {
    this.renderer.setClearColor(isLight ? '#F2EFE7' : '#050608', 1);
    this.fluid.setTheme(isLight);
    this.crystals.setTheme(isLight);
    this.meteorTrail.setTheme(isLight);
    this.introParticles?.setTheme(isLight);
    this.postfx.setTheme(isLight);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public setQualityPreference(pref: QualityPreference): void {
    this.qualityPref = pref;
    if (pref === 'auto') {
      const detected = detectInitialQuality(this.renderer.getContext());
      this.qualityMonitor.reset(performance.now());
      this.applyQualityTier(detected);
    } else {
      this.applyQualityTier(pref);
    }
  }

  private applyQualityTier(tier: QualityTier): void {
    if (this.currentQuality === tier) return;
    this.currentQuality = tier;
    const cfg = FLUID_QUALITY_CONFIG[tier];
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.postfx.setSize(this.viewportW, this.viewportH);
    this.meteorTrail.setSize(this.viewportW, this.viewportH, dpr);
    this.fluid.setQuality(tier);
    this.crystals.setFluidTexture(this.fluid.getDyeTexture());
    this.callbacks.onQualityResolved(tier);
  }

  /**
   * Swaps the active 3D zero-G floating crystal field immediately (root init, mastery update, or dive midpoint).
   */
  public setConstellation(stars: CrystalStarInput[]): void {
    this.syncStarLookups(stars);
    this.lastHoveredId = null;
    this.grabbedStarId = null;
    this.isDraggingCrystal = false;
    const { preferredCameraDistance } = this.crystals.setConstellation(stars);
    this.director.setPreferredDistance(preferredCameraDistance);
  }

  private handleCrystalCollision = (ev: CrystalCollisionEvent): void => {
    soundEngine.playCollision(ev.indexA, ev.indexB, ev.intensity);
    if (this.focused || this.reducedMotion) return;

    this.projTmp.copy(ev.worldPos).project(this.director.camera);
    const nx = this.projTmp.x * 0.5 + 0.5;
    const ny = this.projTmp.y * 0.5 + 0.5;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

    // Emit crisp crystalline stardust sparks right at the 3D collision point!
    this.meteorTrail.emitBurst(
      this.projTmp.x,
      this.projTmp.y,
      ev.colorA,
      Math.round(8 + ev.intensity * 12)
    );

    const power = 0.35 + ev.intensity * 0.55;
    const angle = (ev.indexA * 1.7 + ev.indexB * 2.3) % (Math.PI * 2);
    this.fluid.splat(
      nx,
      ny,
      Math.cos(angle) * 14 * power,
      Math.sin(angle) * 14 * power,
      ev.colorA,
      0.34 * power,
      0.085
    );
    if (ev.colorB !== ev.colorA) {
      this.fluid.splat(
        nx,
        ny,
        -Math.cos(angle) * 12 * power,
        -Math.sin(angle) * 12 * power,
        ev.colorB,
        0.3 * power,
        0.08
      );
    }
  };

  /**
   * Orchestrated recursive constellation dive-in or ascend-out with fluid splash & unfurl bloom.
   */
  public playConstellationDive(
    clickedStarId: string | null,
    direction: 'in' | 'out',
    accentColor: string,
    onMidSwap: () => void,
    onComplete: () => void
  ): void {
    const pos = clickedStarId
      ? this.crystals.getStarWorldPosition(clickedStarId)
      : null;

    if (clickedStarId) {
      this.crystals.setSelectedStar(clickedStarId);
    }
    this.fluid.setAccentColor(accentColor);
    if (direction === 'in') soundEngine.playEnterDomain();
    else soundEngine.playClick(1);

    this.director.startDive(pos, direction, this.reducedMotion, {
      onMidSwap: () => {
        if (!this.reducedMotion) {
          this.fluid.splat(0.5, 0.5, 28, 18, accentColor, 2.0, 0.3);
          this.fluid.splat(0.5, 0.5, -24, -14, accentColor, 1.7, 0.26);
        }
        onMidSwap();
      },
      onComplete: () => {
        this.crystals.setSelectedStar(null);
        onComplete();
      },
    });
  }

  public focusCrystalByStarId(starId: string | null): void {
    this.crystals.setHoveredStar(starId);
    if (starId) {
      const col = this.starColorMap.get(starId);
      if (col) {
        this.fluid.setAccentColor(col);
        this.meteorTrail.setAccentColor(col);
        this.fluid.splat(0.5, 0.5, 10, 8, col, 0.35, 0.11);
      }
    }
  }

  public setHighlightedStars(ids: Set<string> | null, accentColor?: string | null): void {
    this.crystals.setHighlightedStars(ids);
    if (accentColor) {
      this.fluid.setAccentColor(accentColor);
      if (!this.reducedMotion && !this.focused) {
        this.fluid.splat(0.5, 0.5, 10, 8, accentColor, 0.85, 0.22);
      }
    }
  }

  public playEnterCardWall(
    accentColor: string,
    onReady: () => void,
    onComplete: () => void
  ): void {
    this.fluid.setAccentColor(accentColor);
    soundEngine.playEnterDomain();
    this.director.startEnterDomain(new THREE.Vector3(0, 0.5, 0), this.reducedMotion, {
      onMidSplash: () => {
        this.fluid.splat(0.5, 0.5, 36, 20, accentColor, 2.3, 0.32);
      },
      onDomainReady: () => {
        this.sceneKind = 'domain';
        onReady();
      },
      onComplete: () => {
        this.crystals.setSelectedStar(null);
        onComplete();
      },
    });
  }

  public playExitCardWall(onComplete: () => void): void {
    this.sceneKind = 'sea';
    this.director.startExitDomain(this.reducedMotion, () => {
      this.crystals.setSelectedStar(null);
      onComplete();
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private isInteractiveSeaEvent(target: EventTarget | null): boolean {
    if (!this.introDone || this.sceneKind !== 'sea') return false;
    if (!(target instanceof Element)) return true;
    return !target.closest('header, button, a, input, textarea, [data-ui-interactive="true"]');
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.isInteractiveSeaEvent(e.target)) return;
    this.isPointerDown = true;
    this.dragMoved = false;
    this.grabbedStarId = null;
    this.isDraggingCrystal = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.prevX = e.clientX;
    this.prevY = e.clientY;

    // Check if pointer-down landed on a floating crystal so dragging bowls it into neighbors!
    const nx = (e.clientX / Math.max(1, this.viewportW)) * 2 - 1;
    const ny = -(e.clientY / Math.max(1, this.viewportH)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.director.camera);
    const hits = this.raycaster.intersectObjects(this.crystals.getPickableMeshes(), false);
    if (hits.length > 0) {
      const starId = hits[0].object.userData.starId as string;
      const starWorld = this.crystals.getStarWorldPosition(starId);
      if (starWorld) {
        this.grabbedStarId = starId;
        this.director.camera.getWorldDirection(this.camNormalTmp).negate();
        this.dragPlane.setFromNormalAndCoplanarPoint(this.camNormalTmp, starWorld);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const nx = e.clientX / Math.max(1, this.viewportW);
    const ny = 1 - e.clientY / Math.max(1, this.viewportH);

    if (!this.focused && !this.reducedMotion) {
      this.meteorTrail.onPointerMove(nx, ny);
      const dx = (nx - this.lastFluidX) * 32;
      const dy = (ny - this.lastFluidY) * 32;
      if (Math.hypot(dx, dy) > 0.14) {
        // Keep fluid mist reaction whisper-fine so the Active Theory meteor ribbon takes center stage
        this.fluid.splat(nx, ny, dx, dy, undefined, 0.11, 0.055);
      }
    }
    this.lastFluidX = nx;
    this.lastFluidY = ny;

    if (!this.introDone || this.sceneKind !== 'sea') {
      this.hasSweepSample = false;
      return;
    }

    const ndcX = nx * 2 - 1;
    const ndcY = ny * 2 - 1;
    const velNdcX = this.hasSweepSample ? ndcX - this.lastSweepNdcX : 0;
    const velNdcY = this.hasSweepSample ? ndcY - this.lastSweepNdcY : 0;
    this.lastSweepNdcX = ndcX;
    this.lastSweepNdcY = ndcY;
    this.hasSweepSample = true;

    this.pointerNdc.set(ndcX, ndcY);
    this.director.setPointerParallax(ndcX, ndcY);

    if (this.isPointerDown) {
      const movedDist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      if (movedDist > 6) {
        this.dragMoved = true;
      }

      if (this.grabbedStarId && this.dragMoved) {
        // Physically grab & push/bowl this crystal through 3D space into neighboring crystals!
        this.raycaster.setFromCamera(this.pointerNdc, this.director.camera);
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
          if (!this.isDraggingCrystal) {
            this.isDraggingCrystal = true;
            this.crystals.startDragCrystal(this.grabbedStarId, this.dragIntersect);
          } else {
            this.crystals.moveDragCrystal(this.dragIntersect);
          }
        }
        this.prevX = e.clientX;
        this.prevY = e.clientY;
        return;
      }

      if (!this.grabbedStarId) {
        const stepX = (e.clientX - this.prevX) / Math.max(1, this.viewportW);
        const stepY = (e.clientY - this.prevY) / Math.max(1, this.viewportH);
        this.director.orbitDelta(stepX, stepY);
      }
      this.prevX = e.clientX;
      this.prevY = e.clientY;
      return;
    }

    if (!this.isInteractiveSeaEvent(e.target)) {
      if (this.lastHoveredId !== null) {
        this.lastHoveredId = null;
        this.crystals.setHoveredStar(null);
        this.callbacks.onHoverStar(null);
      }
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.director.camera);

    // Brisk cursor sweeps physically nudge & collide with floating crystals in zero-G!
    if (!this.reducedMotion) {
      const sweepHit = this.crystals.applyPointerSweepImpulse(
        this.raycaster.ray,
        velNdcX,
        velNdcY,
        this.director.camera
      );
      if (sweepHit) {
        this.handleCrystalCollision(sweepHit);
      }
    }

    const hits = this.raycaster.intersectObjects(this.crystals.getPickableMeshes(), false);
    const hitId = hits.length > 0 ? (hits[0].object.userData.starId as string) : null;

    if (hitId !== this.lastHoveredId) {
      this.lastHoveredId = hitId;
      this.crystals.setHoveredStar(hitId);
      this.callbacks.onHoverStar(hitId);
      if (hitId) {
        const col = this.starColorMap.get(hitId);
        const idx = this.starIndexMap.get(hitId) ?? 0;
        soundEngine.playHover(idx);
        if (col) {
          this.fluid.setAccentColor(col);
          this.meteorTrail.setAccentColor(col);
          if (!this.reducedMotion) {
            this.fluid.splat(nx, ny, 9, 9, col, 0.24, 0.085);
          }
        }
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    const wasClick = !this.dragMoved;
    const clickedGrabbedId = this.grabbedStarId;
    const wasDraggingCrystal = this.isDraggingCrystal;

    this.isPointerDown = false;
    this.dragMoved = false;
    this.grabbedStarId = null;
    this.isDraggingCrystal = false;

    if (wasDraggingCrystal) {
      this.crystals.endDragCrystal();
      return;
    }

    if (!wasClick || !this.isInteractiveSeaEvent(e.target)) return;

    if (clickedGrabbedId) {
      const idx = this.starIndexMap.get(clickedGrabbedId) ?? 0;
      soundEngine.playClick(idx);
      this.callbacks.onSelectStar(clickedGrabbedId);
      return;
    }

    const nx = (e.clientX / Math.max(1, this.viewportW)) * 2 - 1;
    const ny = -(e.clientY / Math.max(1, this.viewportH)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.director.camera);
    const hits = this.raycaster.intersectObjects(this.crystals.getPickableMeshes(), false);
    if (hits.length > 0) {
      const starId = hits[0].object.userData.starId as string;
      const idx = this.starIndexMap.get(starId) ?? 0;
      soundEngine.playClick(idx);
      this.callbacks.onSelectStar(starId);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.isInteractiveSeaEvent(e.target)) return;
    this.director.zoomDelta(e.deltaY);
  };

  private handleResize = (): void => {
    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;
    const cfg = FLUID_QUALITY_CONFIG[this.currentQuality];
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewportW, this.viewportH, false);
    this.director.setAspect(this.viewportW / Math.max(1, this.viewportH));
    this.fluid.setSize(this.viewportW, this.viewportH);
    this.meteorTrail.setSize(this.viewportW, this.viewportH, dpr);
    this.postfx.setSize(this.viewportW, this.viewportH);
  };

  private handleVisibilityChange = (): void => {
    if (!document.hidden) {
      this.lastFrameMs = performance.now();
      this.lastRenderMs = this.lastFrameMs;
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.fluid.rebuildAfterContextRestore();
    this.crystals.setFluidTexture(this.fluid.getDyeTexture());
    this.handleResize();
  };

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (document.hidden || this.contextLost) return;

    const isFocus = this.focused;
    const minIntervalMs = isFocus ? 1000 / 30 : 0;
    if (minIntervalMs > 0 && nowMs - this.lastRenderMs < minIntervalMs) {
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.lastRenderMs = nowMs;
    this.elapsed += dt;

    const shouldStepDown = this.qualityMonitor.recordFrame(
      nowMs,
      this.qualityPref === 'auto',
      isFocus ? 30 : 60
    );
    if (shouldStepDown && this.currentQuality !== 'low') {
      this.applyQualityTier(stepDownQuality(this.currentQuality));
    }

    const dirState = this.director.update(dt, this.reducedMotion);

    this.fluid.setDomainTint(dirState.domainTint);
    this.fluid.update(dt, !isFocus && !this.reducedMotion);

    this.introParticles?.update(dt, this.introGather, this.introDisperse);

    this.crystals.update(dt, this.director.camera, {
      reducedMotion: this.reducedMotion,
      seaVisibility: dirState.seaVisibility,
      dissolveProgress: dirState.dissolveProgress,
      scatterProgress: dirState.scatterProgress,
      unfurlProgress: dirState.unfurlProgress,
    });

    this.meteorTrail.update(dt, !isFocus && !this.reducedMotion && this.introDone);

    this.postfx.setBloomSpike(dirState.bloomSpike);
    this.postfx.setFocusBlend(this.director.getFocusBlend());
    this.postfx.render(dt, this.elapsed);

    if (this.introDone && dirState.seaVisibility > 0.15) {
      const projected = this.crystals.projectLabels(
        this.director.camera,
        this.viewportW,
        this.viewportH
      );
      this.callbacks.onProjectLabels(projected);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('wheel', this.handleWheel);

    this.postfx.dispose();
    this.fluid.dispose();
    this.crystals.dispose();
    this.meteorTrail.dispose();
    this.introParticles?.dispose();
    this.introParticles = null;
    this.renderer.dispose();
  }
}
