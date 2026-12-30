export type QualityTier = 'high' | 'balanced' | 'low';
export type QualityPreference = 'auto' | QualityTier;

export interface FluidQualityConfig {
  simRes: number;
  dyeRes: number;
  pressureIterations: number;
  dprCap: number;
}

/**
 * Matches Section 3.2 quality table verbatim
 */
export const FLUID_QUALITY_CONFIG: Record<QualityTier, FluidQualityConfig> = {
  high: {
    simRes: 112,
    dyeRes: 512,
    pressureIterations: 16,
    dprCap: 1.5,
  },
  balanced: {
    simRes: 84,
    dyeRes: 384,
    pressureIterations: 12,
    dprCap: 1.25,
  },
  low: {
    simRes: 64,
    dyeRes: 256,
    pressureIterations: 8,
    dprCap: 1,
  },
};

export function stepDownQuality(tier: QualityTier): QualityTier {
  if (tier === 'high') return 'balanced';
  return 'low';
}

/**
 * Inspects WebGL renderer info for initial automatic quality tier (Section 9).
 * Integrated GPUs containing "Intel" or "UHD" start on "balanced".
 */
export function detectInitialQuality(gl: WebGLRenderingContext | WebGL2RenderingContext | null): QualityTier {
  if (!gl) return 'balanced';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/intel|uhd|iris|swiftshader|basic render/i.test(renderer)) {
        return 'balanced';
      }
    }
  } catch {
    return 'balanced';
  }
  return 'high';
}

/**
 * Adaptive FPS monitor (Section 9):
 * - First 3 seconds after boot: average FPS < 40 steps down one tier
 * - Ongoing runtime: FPS continuously < 40 for 5 seconds steps down one tier
 */
export class QualityMonitor {
  private bootTime = 0;
  private bootFrames = 0;
  private bootEvaluated = false;

  private sampleStart = 0;
  private sampleFrames = 0;
  private lowFpsStreakSec = 0;
  private lastFps = 60;

  reset(nowMs: number): void {
    this.bootTime = nowMs;
    this.bootFrames = 0;
    this.bootEvaluated = false;
    this.sampleStart = nowMs;
    this.sampleFrames = 0;
    this.lowFpsStreakSec = 0;
  }

  get currentFps(): number {
    return this.lastFps;
  }

  /**
   * Call once per rendered frame when active (not paused/minimized/throttled).
   * Returns true if quality should step down.
   */
  recordFrame(nowMs: number, autoEnabled: boolean, targetFpsCap = 60): boolean {
    if (this.bootTime === 0) {
      this.reset(nowMs);
      return false;
    }

    // Do not downgrade when intentionally throttled (e.g. focus mode at 30fps)
    if (targetFpsCap < 50) {
      this.sampleStart = nowMs;
      this.sampleFrames = 0;
      this.lowFpsStreakSec = 0;
      return false;
    }

    this.bootFrames++;
    this.sampleFrames++;

    // Boot 3-second evaluation
    if (!this.bootEvaluated && nowMs - this.bootTime >= 3000) {
      this.bootEvaluated = true;
      const bootFps = (this.bootFrames * 1000) / Math.max(1, nowMs - this.bootTime);
      this.lastFps = Math.round(bootFps);
      if (autoEnabled && bootFps < 40) {
        this.sampleStart = nowMs;
        this.sampleFrames = 0;
        this.lowFpsStreakSec = 0;
        return true;
      }
    }

    // Rolling 1-second windows for 5-second streak detection
    const elapsed = nowMs - this.sampleStart;
    if (elapsed >= 1000) {
      const fps = (this.sampleFrames * 1000) / elapsed;
      this.lastFps = Math.round(fps);
      this.sampleStart = nowMs;
      this.sampleFrames = 0;

      if (autoEnabled && fps < 40) {
        this.lowFpsStreakSec += elapsed / 1000;
        if (this.lowFpsStreakSec >= 5) {
          this.lowFpsStreakSec = 0;
          return true;
        }
      } else {
        this.lowFpsStreakSec = 0;
      }
    }

    return false;
  }
}
