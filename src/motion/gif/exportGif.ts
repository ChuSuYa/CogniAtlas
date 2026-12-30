import robotoLatinUrl from '@fontsource/roboto/files/roboto-latin-400-normal.woff2?url';
import type { Card } from '../../content/schema';
import type { LabelMode } from '../kit';
import type { Locale } from '../../app/i18n';
import { t as getT } from '../../app/i18n';
import { saveBinaryFileWithDialog } from '../../native/tauriBridge';
import type { GifWorkerRequest, GifWorkerResponse } from './gif.worker';

export interface GifExportProgress {
  frame: number;
  total: number;
  percent: number;
  estimatedBytes: number;
}

export interface GifExportTask {
  promise: Promise<{ saved: boolean; cancelled?: boolean; path?: string; bytes?: number }>;
  cancel: () => void;
}

let nextJobId = 1;

/**
 * Exports a 560x350 15fps infinite-loop GIF in a dedicated Web Worker (Section 6.6),
 * passing the Inter Tight font URL into the worker (Section 11.5), and saving via native Save As dialog
 * with default filename "知域-<中文标题>.gif".
 */
export function startCardGifExport(
  card: Card,
  opts: {
    themeMode: 'dark' | 'light';
    accentColor: string;
    labels: LabelMode;
    locale?: Locale;
    onProgress: (p: GifExportProgress) => void;
  }
): GifExportTask {
  const jobId = nextJobId++;
  const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' });
  let finished = false;
  let cancelled = false;

  const cleanup = () => {
    if (!finished) {
      finished = true;
      worker.terminate();
    }
  };

  let cancelFn = () => {
    if (finished || cancelled) return;
    cancelled = true;
    worker.postMessage({ type: 'cancel', jobId } satisfies GifWorkerRequest);
    cleanup();
  };

  const promise = new Promise<{
    saved: boolean;
    cancelled?: boolean;
    path?: string;
    bytes?: number;
  }>((resolve, reject) => {
    cancelFn = () => {
      if (finished || cancelled) return;
      cancelled = true;
      worker.postMessage({ type: 'cancel', jobId } satisfies GifWorkerRequest);
      cleanup();
      resolve({ saved: false, cancelled: true });
    };

    worker.onmessage = async (event: MessageEvent<GifWorkerResponse>) => {
      if (finished || cancelled) return;
      const msg = event.data;
      if (msg.jobId !== jobId) return;

      if (msg.type === 'progress') {
        const frame = msg.frame ?? 0;
        const total = Math.max(1, msg.total ?? 1);
        opts.onProgress({
          frame,
          total,
          percent: Math.round((frame / total) * 100),
          estimatedBytes: msg.estimatedBytes ?? 0,
        });
      } else if (msg.type === 'cancelled') {
        cancelled = true;
        cleanup();
        resolve({ saved: false, cancelled: true });
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.error || 'GIF export failed'));
      } else if (msg.type === 'done' && msg.bytes) {
        if (cancelled) return;
        const bytes = msg.bytes;
        cleanup();
        const locale = opts.locale ?? (opts.labels === 'en' ? 'en' : 'zh');
        const dict = getT(locale);
        const rawTitle = locale === 'en' ? card.titleEn : card.titleZh;
        const safeTitle = rawTitle.replace(/[\\/:*?"<>|]/g, '-');
        const defaultFilename = `${dict.player.gifFilenamePrefix}-${safeTitle}.gif`;
        try {
          const result = await saveBinaryFileWithDialog(
            bytes,
            defaultFilename,
            dict.player.gifFilterName,
            ['gif']
          );
          if (cancelled) return;
          resolve({
            saved: result.saved,
            path: result.path,
            bytes: bytes.byteLength,
          });
        } catch (saveErr) {
          if (!cancelled) reject(saveErr);
        }
      }
    };

    worker.onerror = (err) => {
      if (finished || cancelled) return;
      cleanup();
      reject(new Error(err.message || 'GIF Worker runtime error'));
    };

    const req: GifWorkerRequest = {
      type: 'start',
      jobId,
      kind: card.motion.kind,
      sceneId: card.motion.scene,
      params: card.motion.params,
      durationSec: card.motion.durationSec,
      themeMode: opts.themeMode,
      accentColor: opts.accentColor,
      labels: opts.labels,
      width: 560,
      height: 350,
      fps: 15,
      fontUrl: new URL(robotoLatinUrl, window.location.href).href,
    };
    worker.postMessage(req);
  });

  return { promise, cancel: cancelFn };
}
