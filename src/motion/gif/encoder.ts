import { applyPalette, GIFEncoder, quantize } from 'gifenc';

export interface GifEncodeResult {
  bytes: Uint8Array;
  frameCount: number;
}

/**
 * Pure RGBA-frames -> GIF89a infinite-loop encoder using gifenc (Section 6.6).
 * Exported standalone so both the Web Worker and Vitest gif.test.ts exercise the exact same code path.
 */
export function encodeRgbaFramesToGif(
  frames: Array<Uint8Array | Uint8ClampedArray>,
  width: number,
  height: number,
  fps = 15
): GifEncodeResult {
  const gif = GIFEncoder();
  const delayMs = Math.round(1000 / Math.max(1, fps));

  for (let i = 0; i < frames.length; i++) {
    const rgba = frames[i];
    const palette = quantize(rgba, 256, { format: 'rgb565' });
    const indexed = applyPalette(rgba, palette, 'rgb565');
    gif.writeFrame(indexed, width, height, {
      palette,
      delay: delayMs,
      repeat: i === 0 ? 0 : undefined,
    });
  }

  gif.finish();
  return {
    bytes: gif.bytes(),
    frameCount: frames.length,
  };
}
