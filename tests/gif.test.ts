import { describe, expect, it } from 'vitest';
import { encodeRgbaFramesToGif } from '../src/motion/gif/encoder';

function makeSyntheticFrame(width: number, height: number, frameIdx: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const band = ((x + frameIdx * 7) % width) / width;
      rgba[i] = Math.round(20 + band * 200);
      rgba[i + 1] = Math.round(40 + ((y / height) * 180));
      rgba[i + 2] = Math.round(80 + ((frameIdx * 35) % 160));
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

/**
 * Minimal spec-accurate GIF89a block parser to count image descriptors (0x2C)
 * without false positives inside compressed LZW sub-block payloads.
 */
function countGifImageDescriptors(bytes: Uint8Array): number {
  if (bytes.length < 13) return 0;
  let pos = 6; // skip GIF89a header
  const packed = bytes[pos + 4];
  pos += 7; // logical screen descriptor

  // Skip Global Color Table if present
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    pos += gctSize;
  }

  let frames = 0;
  while (pos < bytes.length) {
    const block = bytes[pos++];
    if (block === 0x3b) {
      // Trailer
      break;
    }
    if (block === 0x21) {
      // Extension block
      pos += 1; // extension label
      while (pos < bytes.length) {
        const subLen = bytes[pos++];
        if (subLen === 0) break;
        pos += subLen;
      }
      continue;
    }
    if (block === 0x2c) {
      // Image Descriptor
      frames += 1;
      const imgPacked = bytes[pos + 8];
      pos += 9;
      if ((imgPacked & 0x80) !== 0) {
        const lctSize = 3 * (1 << ((imgPacked & 0x07) + 1));
        pos += lctSize;
      }
      pos += 1; // LZW minimum code size
      while (pos < bytes.length) {
        const subLen = bytes[pos++];
        if (subLen === 0) break;
        pos += subLen;
      }
      continue;
    }
    throw new Error(`Unexpected GIF block byte 0x${block.toString(16)} at offset ${pos - 1}`);
  }

  return frames;
}

describe('GIF89a encoder (gifenc wrapper)', () => {
  it('encodes synthetic RGBA frames into a valid looping GIF89a with exact frame count', () => {
    const width = 64;
    const height = 40;
    const frameCount = 6;
    const frames = Array.from({ length: frameCount }, (_, i) =>
      makeSyntheticFrame(width, height, i)
    );

    const result = encodeRgbaFramesToGif(frames, width, height, 15);
    expect(result.frameCount).toBe(frameCount);
    expect(result.bytes.length).toBeGreaterThan(200);

    // 1. ASCII header GIF89a
    const header = String.fromCharCode(...result.bytes.slice(0, 6));
    expect(header).toBe('GIF89a');

    // 2. NETSCAPE2.0 infinite loop application extension
    const ascii = Array.from(result.bytes, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
    expect(ascii.includes('NETSCAPE2.0')).toBe(true);

    // 3. Exact frame descriptor count and trailer byte
    expect(countGifImageDescriptors(result.bytes)).toBe(frameCount);
    expect(result.bytes[result.bytes.length - 1]).toBe(0x3b);
  });
});
