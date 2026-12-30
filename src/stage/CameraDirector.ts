import * as THREE from 'three';

export function cubicBezier(p1x: number, p1y: number, p2x: number, p2y: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const u = 1 - t;
    const bx = 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t;
    const dbx = 3 * u * u * p1x + 6 * u * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
    if (Math.abs(dbx) < 1e-6) break;
    t = Math.max(0, Math.min(1, t - (bx - x) / dbx));
  }
  const u = 1 - t;
  return 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t;
}

export function easeCamera(t: number): number {
  return cubicBezier(0.83, 0, 0.17, 1, t);
}

export function easeMain(t: number): number {
  return cubicBezier(0.22, 1, 0.36, 1, t);
}

export type TransitionKind = 'idle' | 'entering' | 'exiting' | 'diving';

export interface CameraDirectorState {
  seaVisibility: number;
  dissolveProgress: number;
  scatterProgress: number;
  bloomSpike: number;
  domainTint: number;
  unfurlProgress: number;
  transitionKind: TransitionKind;
}

export interface EnterTransitionCallbacks {
  onMidSplash: () => void;
  onDomainReady: () => void;
  onComplete: () => void;
}

export interface DiveTransitionCallbacks {
  onMidSwap: () => void;
  onComplete: () => void;
}

/**
 * Controls the single WebGL camera across recursive Star-Sea Network dives,
 * orbital exploration, and smooth Card Wall / Reading Theater transitions.
 */
export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;

  private azimuth = 0.25;
  private targetAzimuth = 0.25;
  private elevation = 0.44;
  private targetElevation = 0.44;
  private baseDistance = 15.2;
  private targetBaseDistance = 15.2;
  private zoomFactor = 1.0;
  private targetZoomFactor = 1.0;
  private readonly seaLookTarget = new THREE.Vector3(0, -0.04, 0);

  private pointerParallaxX = 0;
  private pointerParallaxY = 0;
  private introPullback = 0;

  private kind: TransitionKind = 'idle';
  private elapsedMs = 0;
  private transitionStartMs = 0;
  private durationMs = 1200;
  private reducedMotion = false;
  private splashFired = false;
  private domainReadyFired = false;
  private diveSwapped = false;
  private diveDirection: 'in' | 'out' = 'in';

  private startPos = new THREE.Vector3();
  private controlPos = new THREE.Vector3();
  private endPos = new THREE.Vector3();
  private startLook = new THREE.Vector3();
  private endLook = new THREE.Vector3();

  private enterCallbacks: EnterTransitionCallbacks | null = null;
  private exitCompleteCb: (() => void) | null = null;
  private diveCallbacks: DiveTransitionCallbacks | null = null;

  private sceneKind: 'sea' | 'domain' = 'sea';
  private focusBlend = 0;
  private targetFocusBlend = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 120);
    this.camera.position.set(0, 0, 8.6);
    this.camera.lookAt(0, 0, 0);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public setIntroPullback(v: number): void {
    this.introPullback = Math.max(0, Math.min(1, v));
  }

  public setPreferredDistance(dist: number): void {
    this.targetBaseDistance = THREE.MathUtils.clamp(dist, 11.2, 17.5);
  }

  public setMode(sceneKind: 'sea' | 'domain', focused: boolean): void {
    this.sceneKind = sceneKind;
    this.targetFocusBlend = focused ? 1 : 0;
  }

  public getFocusBlend(): number {
    return this.focusBlend;
  }

  public orbitDelta(dxNorm: number, dyNorm: number): void {
    if (this.kind !== 'idle' || this.sceneKind !== 'sea') return;
    this.targetAzimuth -= dxNorm * 2.8;
    this.targetElevation = THREE.MathUtils.clamp(
      this.targetElevation + dyNorm * 1.4,
      -0.12,
      0.85
    );
  }

  public zoomDelta(wheelDeltaY: number): void {
    if (this.kind !== 'idle' || this.sceneKind !== 'sea') return;
    const step = Math.sign(wheelDeltaY) * 0.06;
    this.targetZoomFactor = THREE.MathUtils.clamp(this.targetZoomFactor + step, 0.78, 1.32);
  }

  public setPointerParallax(nx: number, ny: number): void {
    this.pointerParallaxX = nx;
    this.pointerParallaxY = ny;
  }

  /**
   * Silky 680ms recursive constellation dive-in / ascend-out transition:
   * - 0-300ms: camera swoops toward selected star (or pulls smoothly back on ascend) + FOV pulse
   * - 300ms: midpoint swap swaps 3D constellation children + fluid dye splash
   * - 300-680ms: camera glides to framing orbit as new child network blooms smoothly outward
   */
  public startDive(
    targetWorldPos: THREE.Vector3 | null,
    direction: 'in' | 'out',
    reducedMotion: boolean,
    callbacks: DiveTransitionCallbacks
  ): void {
    this.kind = 'diving';
    this.diveDirection = direction;
    this.elapsedMs = 0;
    this.transitionStartMs = performance.now();
    this.reducedMotion = reducedMotion;
    this.durationMs = reducedMotion ? 140 : 500;
    this.diveSwapped = false;
    this.diveCallbacks = callbacks;
    this.enterCallbacks = null;
    this.exitCompleteCb = null;
    this.sceneKind = 'sea';
    this.targetZoomFactor = 1.0;

    this.startPos.copy(this.camera.position);
    this.startLook.copy(this.seaLookTarget);

    if (direction === 'in' && targetWorldPos) {
      const dir = new THREE.Vector3().subVectors(targetWorldPos, this.startPos).normalize();
      this.endPos.copy(targetWorldPos).addScaledVector(dir, -1.6);
      this.endLook.copy(targetWorldPos);
    } else {
      // Ascend back out smoothly
      this.endPos.copy(this.startPos).multiplyScalar(1.24);
      this.endLook.copy(this.seaLookTarget);
    }
  }

  public startEnterDomain(
    targetWorldPos: THREE.Vector3,
    reducedMotion: boolean,
    callbacks: EnterTransitionCallbacks
  ): void {
    this.kind = 'entering';
    this.elapsedMs = 0;
    this.transitionStartMs = performance.now();
    this.reducedMotion = reducedMotion;
    this.durationMs = reducedMotion ? 200 : 680;
    this.splashFired = false;
    this.domainReadyFired = false;
    this.enterCallbacks = callbacks;
    this.exitCompleteCb = null;
    this.diveCallbacks = null;

    this.startPos.copy(this.camera.position);
    this.startLook.copy(this.seaLookTarget);

    const dir = new THREE.Vector3().subVectors(targetWorldPos, this.startPos).normalize();
    this.endPos.copy(targetWorldPos).addScaledVector(dir, 0.55);
    this.endLook.copy(targetWorldPos).addScaledVector(dir, 3.0);

    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    this.controlPos
      .copy(this.startPos)
      .lerp(this.endPos, 0.45)
      .addScaledVector(side, 1.5)
      .add(new THREE.Vector3(0, 0.8, 0));
  }

  public startExitDomain(reducedMotion: boolean, onComplete: () => void): void {
    this.kind = 'exiting';
    this.elapsedMs = 0;
    this.transitionStartMs = performance.now();
    this.reducedMotion = reducedMotion;
    this.durationMs = reducedMotion ? 180 : 500;
    this.exitCompleteCb = onComplete;
    this.enterCallbacks = null;
    this.diveCallbacks = null;

    this.startPos.copy(this.camera.position);
    this.computeSeaPosition(this.endPos);
    this.controlPos
      .copy(this.startPos)
      .lerp(this.endPos, 0.5)
      .add(new THREE.Vector3(0, 0.9, 0));
  }

  private computeSeaPosition(out: THREE.Vector3): THREE.Vector3 {
    const aspectScale = Math.max(1.0, 1.72 / Math.max(1.15, this.camera.aspect));
    const dist = this.baseDistance * aspectScale * this.zoomFactor;
    const az = this.azimuth + this.pointerParallaxX * 0.08;
    const el = this.elevation + this.pointerParallaxY * 0.05;
    out.set(
      Math.cos(el) * Math.sin(az) * dist,
      Math.sin(el) * dist + this.seaLookTarget.y,
      Math.cos(el) * Math.cos(az) * dist
    );
    return out;
  }

  public update(dt: number, isReducedMotion: boolean): CameraDirectorState {
    const clampedDt = Math.min(dt, 0.05);
    const damp = isReducedMotion ? 1 : 1 - Math.exp(-clampedDt * 6.5);

    this.azimuth += (this.targetAzimuth - this.azimuth) * damp;
    this.elevation += (this.targetElevation - this.elevation) * damp;
    this.baseDistance += (this.targetBaseDistance - this.baseDistance) * damp;
    this.zoomFactor += (this.targetZoomFactor - this.zoomFactor) * damp;
    this.focusBlend +=
      (this.targetFocusBlend - this.focusBlend) *
      (isReducedMotion ? 1 : 1 - Math.exp(-clampedDt * 7.5));

    if (this.kind === 'diving') {
      this.elapsedMs = Math.max(this.elapsedMs + clampedDt * 1000, performance.now() - this.transitionStartMs);
      const p = Math.min(1, this.elapsedMs / this.durationMs);
      const mid = 0.44;

      if (!this.diveSwapped && p >= mid) {
        this.diveSwapped = true;
        this.diveCallbacks?.onMidSwap();
      }

      if (this.reducedMotion) {
        this.computeSeaPosition(this.camera.position);
        this.camera.lookAt(this.seaLookTarget);
        const unfurl = p < mid ? 1 - p / mid : (p - mid) / (1 - mid);
        if (p >= 1) {
          this.kind = 'idle';
          this.diveCallbacks?.onComplete();
          this.diveCallbacks = null;
        }
        return {
          seaVisibility: 1,
          dissolveProgress: 0,
          scatterProgress: 0,
          bloomSpike: 0,
          domainTint: 0,
          unfurlProgress: easeMain(unfurl),
          transitionKind: this.kind,
        };
      }

      const seaTarget = this.computeSeaPosition(new THREE.Vector3());
      if (p < mid) {
        const local = easeCamera(p / mid);
        this.camera.position.lerpVectors(this.startPos, this.endPos, local);
        const look = new THREE.Vector3().lerpVectors(this.startLook, this.endLook, local);
        this.camera.lookAt(look);
        this.camera.fov = THREE.MathUtils.lerp(45, this.diveDirection === 'in' ? 35 : 50, local);
        this.camera.updateProjectionMatrix();
        return {
          seaVisibility: 1 - local * 0.72,
          dissolveProgress: this.diveDirection === 'in' ? local * 0.9 : 0,
          scatterProgress: local * 0.75,
          bloomSpike: Math.sin(local * Math.PI) * 0.55,
          domainTint: local * 0.35,
          unfurlProgress: 1,
          transitionKind: this.kind,
        };
      } else {
        const local = easeMain((p - mid) / (1 - mid));
        // Pull smoothly from slightly closer/farther into canonical orbit framing
        const entryPos = seaTarget
          .clone()
          .multiplyScalar(this.diveDirection === 'in' ? 1.18 : 0.86);
        this.camera.position.lerpVectors(entryPos, seaTarget, local);
        this.camera.lookAt(this.seaLookTarget);
        this.camera.fov = THREE.MathUtils.lerp(
          this.diveDirection === 'in' ? 37 : 49,
          45,
          local
        );
        this.camera.updateProjectionMatrix();

        if (p >= 1) {
          this.kind = 'idle';
          this.diveCallbacks?.onComplete();
          this.diveCallbacks = null;
        }
        return {
          seaVisibility: 0.25 + local * 0.75,
          dissolveProgress: 0,
          scatterProgress: 0,
          bloomSpike: (1 - local) * 0.32,
          domainTint: (1 - local) * 0.25,
          unfurlProgress: local,
          transitionKind: this.kind,
        };
      }
    }

    if (this.kind === 'entering') {
      this.elapsedMs = Math.max(this.elapsedMs + clampedDt * 1000, performance.now() - this.transitionStartMs);
      const ms = this.elapsedMs;

      if (this.reducedMotion) {
        const p = Math.min(1, ms / this.durationMs);
        if (!this.splashFired && p >= 0.3) {
          this.splashFired = true;
          this.enterCallbacks?.onMidSplash();
        }
        if (!this.domainReadyFired && p >= 0.5) {
          this.domainReadyFired = true;
          this.enterCallbacks?.onDomainReady();
        }
        if (p >= 1) {
          this.kind = 'idle';
          this.sceneKind = 'domain';
          this.enterCallbacks?.onComplete();
          this.enterCallbacks = null;
        }
        return {
          seaVisibility: 1 - p,
          dissolveProgress: p,
          scatterProgress: 0,
          bloomSpike: 0,
          domainTint: p,
          unfurlProgress: 1,
          transitionKind: this.kind,
        };
      }

      const flightT = easeCamera(Math.min(1, ms / 440));
      const u = 1 - flightT;
      this.camera.position.set(
        u * u * this.startPos.x + 2 * u * flightT * this.controlPos.x + flightT * flightT * this.endPos.x,
        u * u * this.startPos.y + 2 * u * flightT * this.controlPos.y + flightT * flightT * this.endPos.y,
        u * u * this.startPos.z + 2 * u * flightT * this.controlPos.z + flightT * flightT * this.endPos.z
      );
      const look = new THREE.Vector3().lerpVectors(this.startLook, this.endLook, flightT);
      this.camera.lookAt(look);
      this.camera.fov = THREE.MathUtils.lerp(45, 33, flightT);
      this.camera.updateProjectionMatrix();

      if (!this.splashFired && ms >= 180) {
        this.splashFired = true;
        this.enterCallbacks?.onMidSplash();
      }
      const bloomPeak =
        ms >= 140 && ms <= 540
          ? Math.sin(Math.min(1, (ms - 140) / 400) * Math.PI) * 0.72
          : 0;

      const dissolve = THREE.MathUtils.clamp((ms - 280) / 220, 0, 1);
      const scatter = easeMain(Math.min(1, ms / 380));

      if (!this.domainReadyFired && ms >= 340) {
        this.domainReadyFired = true;
        this.enterCallbacks?.onDomainReady();
      }

      const seaVis = ms < 480 ? 1 : Math.max(0, 1 - (ms - 480) / 180);
      const domainTint = easeMain(THREE.MathUtils.clamp((ms - 180) / 460, 0, 1));

      if (ms >= this.durationMs) {
        this.kind = 'idle';
        this.sceneKind = 'domain';
        this.enterCallbacks?.onComplete();
        this.enterCallbacks = null;
      }

      return {
        seaVisibility: seaVis,
        dissolveProgress: dissolve,
        scatterProgress: scatter,
        bloomSpike: bloomPeak,
        domainTint,
        unfurlProgress: 1,
        transitionKind: this.kind,
      };
    }

    if (this.kind === 'exiting') {
      this.elapsedMs = Math.max(this.elapsedMs + clampedDt * 1000, performance.now() - this.transitionStartMs);
      const p = Math.min(1, this.elapsedMs / this.durationMs);
      const e = easeCamera(p);

      if (!this.reducedMotion) {
        const u = 1 - e;
        this.camera.position.set(
          u * u * this.startPos.x + 2 * u * e * this.controlPos.x + e * e * this.endPos.x,
          u * u * this.startPos.y + 2 * u * e * this.controlPos.y + e * e * this.endPos.y,
          u * u * this.startPos.z + 2 * u * e * this.controlPos.z + e * e * this.endPos.z
        );
        this.camera.lookAt(this.seaLookTarget);
        this.camera.fov = THREE.MathUtils.lerp(33, 45, e);
        this.camera.updateProjectionMatrix();
      } else {
        this.computeSeaPosition(this.camera.position);
        this.camera.lookAt(this.seaLookTarget);
        this.camera.fov = 45;
        this.camera.updateProjectionMatrix();
      }

      if (p >= 1) {
        this.kind = 'idle';
        this.sceneKind = 'sea';
        this.exitCompleteCb?.();
        this.exitCompleteCb = null;
      }

      return {
        seaVisibility: easeMain(p),
        dissolveProgress: Math.max(0, 1 - p * 1.8),
        scatterProgress: 1 - easeMain(p),
        bloomSpike: 0,
        domainTint: 1 - easeMain(p),
        unfurlProgress: 1,
        transitionKind: this.kind,
      };
    }

    if (this.sceneKind === 'sea') {
      const seaPos = this.computeSeaPosition(new THREE.Vector3());
      const introStart = new THREE.Vector3(0, 0, 8.2);
      const pull = easeMain(this.introPullback);
      this.camera.position.lerpVectors(introStart, seaPos, pull);
      this.camera.lookAt(0, this.seaLookTarget.y * pull, 0);
      if (Math.abs(this.camera.fov - 45) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 45, damp);
        this.camera.updateProjectionMatrix();
      }
      return {
        seaVisibility: pull,
        dissolveProgress: 0,
        scatterProgress: 0,
        bloomSpike: 0,
        domainTint: 0,
        unfurlProgress: 1,
        transitionKind: 'idle',
      };
    }

    return {
      seaVisibility: 0,
      dissolveProgress: 1,
      scatterProgress: 1,
      bloomSpike: 0,
      domainTint: 1,
      unfurlProgress: 1,
      transitionKind: 'idle',
    };
  }
}
