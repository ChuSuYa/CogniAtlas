/// <reference lib="webworker" />

import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { createMotionTheme, loopT, type LabelMode } from '../kit';
import { resolveMotionScene } from '../registry';

export interface GifWorkerRequest {
  type: 'start' | 'cancel';
  jobId: number;
  kind?: 'hero' | 'template';
  sceneId?: string;
  params?: Record<string, unknown>;
  durationSec?: number;
  themeMode?: 'dark' | 'light';
  accentColor?: string;
  labels?: LabelMode;
  width?: number;
  height?: number;
  fps?: number;
  fontUrl?: string;
}

export interface GifWorkerResponse {
  type: 'progress' | 'done' | 'error' | 'cancelled';
  jobId: number;
  frame?: number;
  total?: number;
  estimatedBytes?: number;
  bytes?: Uint8Array;
  error?: string;
}

let cancelledJobId = -1;
let fontLoaded = false;

async function ensureWorkerFont(fontUrl?: string): Promise<void> {
  if (fontLoaded || !fontUrl || typeof FontFace === 'undefined') return;
  try {
    const face = new FontFace('Roboto', `url(${fontUrl})`, {
      weight: '400',
    });
    await face.load();
    (self as unknown as { fonts?: { add: (f: FontFace) => void } }).fonts?.add(face);
    fontLoaded = true;
  } catch {
    // Gracefully keep system fonts if worker FontFace load fails
  }
}

self.onmessage = async (event: MessageEvent<GifWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelledJobId = msg.jobId;
    return;
  }
  if (msg.type !== 'start') return;

  const {
    jobId,
    kind = 'hero',
    sceneId = '',
    params,
    durationSec = 5,
    themeMode = 'dark',
    accentColor = '#3DDC97',
    labels = 'both',
    width = 560,
    height = 350,
    fps = 15,
    fontUrl,
  } = msg;

  try {
    await ensureWorkerFont(fontUrl);

    const scene = resolveMotionScene(kind, sceneId);
    if (!scene) {
      self.postMessage({
        type: 'error',
        jobId,
        error: `Unregistered motion scene: ${kind}/${sceneId}`,
      } satisfies GifWorkerResponse);
      return;
    }

    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const delayMs = Math.round(1000 / fps);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Failed to create OffscreenCanvas 2D context');
    }

    const theme = createMotionTheme(themeMode, accentColor);
    const gif = GIFEncoder();

    for (let i = 0; i < totalFrames; i++) {
      if (cancelledJobId === jobId) {
        self.postMessage({ type: 'cancelled', jobId } satisfies GifWorkerResponse);
        return;
      }

      const t = loopT(i / totalFrames);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      scene({
        ctx,
        width,
        height,
        t,
        theme,
        labels,
        params,
      });
      ctx.restore();

      const imageData = ctx.getImageData(0, 0, width, height);
      const palette = quantize(imageData.data, 256, { format: 'rgb565' });
      const indexed = applyPalette(imageData.data, palette, 'rgb565');

      gif.writeFrame(indexed, width, height, {
        palette,
        delay: delayMs,
        repeat: i === 0 ? 0 : undefined,
      });

      const currentBytes = gif.bytesView().byteLength;
      const estimatedBytes = Math.round((currentBytes / (i + 1)) * totalFrames);

      self.postMessage({
        type: 'progress',
        jobId,
        frame: i + 1,
        total: totalFrames,
        estimatedBytes,
      } satisfies GifWorkerResponse);
    }

    gif.finish();
    const bytes = gif.bytes();
    self.postMessage(
      {
        type: 'done',
        jobId,
        bytes,
        total: totalFrames,
        estimatedBytes: bytes.byteLength,
      } satisfies GifWorkerResponse,
      [bytes.buffer]
    );
  } catch (err) {
    self.postMessage({
      type: 'error',
      jobId,
      error: err instanceof Error ? err.message : String(err),
    } satisfies GifWorkerResponse);
  }
};
