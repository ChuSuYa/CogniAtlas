import { createMotionTheme, fontMono, loopT, type LabelMode, type Scene, type SceneContext } from './kit';

export interface MotionHandle {
  id: string;
  canvas: HTMLCanvasElement;
  scene: Scene;
  accentColor: string;
  themeMode: 'dark' | 'light';
  labels: LabelMode;
  durationSec: number;
  params?: Record<string, unknown>;
  /** Hide title metadata on unflipped flashcards */
  hideTitle?: boolean;
  /** True for Theater hero stage (always gets priority slot) */
  priority: boolean;
  /** Whether the widget wants live playback right now (e.g. hovered or theater playing) */
  wantsPlay: boolean;
  speed: number;
  t: number;
  onTimeUpdate?: (t: number) => void;
}

const MAX_CONCURRENT_PLAYING = 8; // Section 6.5
const MAX_STATIC_CACHE_ENTRIES = 64;

/**
 * Safely renders a scene with an error boundary (Section 6.5).
 * On failure, draws a crisp fallback notice and logs the error.
 */
export function safeRenderScene(
  scene: Scene | undefined,
  sc: SceneContext,
  sceneId: string
): boolean {
  if (!scene) {
    renderErrorFallback(sc, `MISSING SCENE: ${sceneId}`);
    return false;
  }
  try {
    sc.ctx.save();
    scene(sc);
    sc.ctx.restore();
    return true;
  } catch (err) {
    sc.ctx.restore();
    console.error(`[motion] Scene "${sceneId}" failed to render:`, err);
    renderErrorFallback(sc, '动图渲染失败');
    return false;
  }
}

function renderErrorFallback(sc: SceneContext, message: string): void {
  const { ctx, width, height, theme } = sc;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(12, 12, width - 24, height - 24);
  ctx.font = fontMono(11, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, width * 0.5, height * 0.5);
}

/**
 * Single global rAF motion scheduler (Section 6.5):
 * - IntersectionObserver tracks canvas visibility
 * - Enforces at most 8 simultaneously animating canvases
 * - Caches static t=0.35 thumbnails for idle cards to avoid redundant redraws
 */
class MotionScheduler {
  private handles = new Map<string, MotionHandle>();
  private visibleIds = new Set<string>();
  private staticCache = new Map<string, HTMLCanvasElement>();
  private observer: IntersectionObserver | null = null;
  private rafId = 0;
  private lastMs = 0;

  private ensureObserver(): void {
    if (this.observer || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.motionId;
          if (!id) continue;
          if (entry.isIntersecting) {
            this.visibleIds.add(id);
            const h = this.handles.get(id);
            if (h) {
              if (!h.wantsPlay) {
                this.drawStaticOrCurrent(h);
              } else {
                this.ensureLoop();
              }
            }
          } else {
            this.visibleIds.delete(id);
          }
        }
      },
      { rootMargin: '80px' }
    );
  }

  public register(handle: MotionHandle): void {
    this.ensureObserver();
    handle.canvas.dataset.motionId = handle.id;
    this.handles.set(handle.id, handle);
    this.visibleIds.add(handle.id);
    this.observer?.observe(handle.canvas);
    this.drawStaticOrCurrent(handle);
    if (handle.wantsPlay) {
      this.ensureLoop();
    }
  }

  public update(id: string, patch: Partial<MotionHandle>): void {
    const h = this.handles.get(id);
    if (!h) return;
    const prevPlay = h.wantsPlay;
    const visualChanged =
      patch.themeMode !== undefined ||
      patch.labels !== undefined ||
      patch.accentColor !== undefined ||
      patch.t !== undefined ||
      patch.scene !== undefined ||
      patch.hideTitle !== undefined;

    Object.assign(h, patch);
    if (visualChanged || (prevPlay && !h.wantsPlay)) {
      this.drawStaticOrCurrent(h);
    }
    if (h.wantsPlay) {
      this.ensureLoop();
    }
  }

  public unregister(id: string): void {
    const h = this.handles.get(id);
    if (h) {
      this.observer?.unobserve(h.canvas);
    }
    this.handles.delete(id);
    this.visibleIds.delete(id);
  }

  public renderSingleFrame(handle: MotionHandle, tOverride?: number): void {
    const canvas = handle.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(48, Math.round(rect.width || canvas.clientWidth || 320));
    const cssH = Math.max(30, Math.round(rect.height || canvas.clientHeight || 200));
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sc: SceneContext = {
      ctx,
      width: cssW,
      height: cssH,
      t: loopT(tOverride ?? handle.t),
      theme: createMotionTheme(handle.themeMode, handle.accentColor),
      labels: handle.labels,
      params: handle.params,
      hideTitle: handle.hideTitle,
    };
    safeRenderScene(handle.scene, sc, handle.id);
  }

  /**
   * Renders a cached static t=0.35 bitmap for idle thumbnails (Section 4.4 & 6.5)
   */
  private drawStaticOrCurrent(handle: MotionHandle): void {
    if (handle.priority || handle.wantsPlay) {
      this.renderSingleFrame(handle);
      return;
    }
    const canvas = handle.canvas;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(48, Math.round(rect.width || canvas.clientWidth || 320));
    const cssH = Math.max(30, Math.round(rect.height || canvas.clientHeight || 200));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cacheKey = `${handle.id}:${handle.themeMode}:${handle.labels}:${handle.hideTitle ? 1 : 0}:${cssW}x${cssH}@${dpr}:${handle.t.toFixed(3)}`;

    let cached = this.staticCache.get(cacheKey);
    if (!cached && typeof document !== 'undefined') {
      cached = document.createElement('canvas');
      cached.width = Math.round(cssW * dpr);
      cached.height = Math.round(cssH * dpr);
      const offCtx = cached.getContext('2d');
      if (offCtx) {
        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const sc: SceneContext = {
          ctx: offCtx,
          width: cssW,
          height: cssH,
          t: loopT(handle.t),
          theme: createMotionTheme(handle.themeMode, handle.accentColor),
          labels: handle.labels,
          params: handle.params,
          hideTitle: handle.hideTitle,
        };
        safeRenderScene(handle.scene, sc, handle.id);
        // Bound cache memory cleanly and release evicted canvas backing stores immediately
        if (this.staticCache.size >= MAX_STATIC_CACHE_ENTRIES) {
          const oldestKey = this.staticCache.keys().next().value;
          if (oldestKey) {
            const evicted = this.staticCache.get(oldestKey);
            if (evicted) {
              evicted.width = 0;
              evicted.height = 0;
            }
            this.staticCache.delete(oldestKey);
          }
        }
        this.staticCache.set(cacheKey, cached);
      }
    }

    if (cached) {
      if (canvas.width !== cached.width || canvas.height !== cached.height) {
        canvas.width = cached.width;
        canvas.height = cached.height;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(cached, 0, 0);
      }
    } else {
      this.renderSingleFrame(handle);
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== 0) return;
    this.lastMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (nowMs: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;

    if (typeof document !== 'undefined' && document.hidden) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    // Collect active visible players (priority Theater first, max 8 concurrent)
    const active: MotionHandle[] = [];
    for (const h of this.handles.values()) {
      if (h.wantsPlay && (h.priority || this.visibleIds.has(h.id))) {
        active.push(h);
      }
    }

    active.sort((a, b) => Number(b.priority) - Number(a.priority));

    const limit = Math.min(active.length, MAX_CONCURRENT_PLAYING);
    for (let i = 0; i < limit; i++) {
      const h = active[i];
      const nextT = (h.t + (dt * h.speed) / Math.max(0.5, h.durationSec)) % 1;
      h.t = nextT;
      this.renderSingleFrame(h, nextT);
      h.onTimeUpdate?.(nextT);
    }

    // Sleep rAF completely when no registered canvas wants playback (zero idle CPU)
    if (active.length > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.rafId = 0;
    }
  };
}

export const motionScheduler = new MotionScheduler();
