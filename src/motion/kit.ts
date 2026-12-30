export type LabelMode = 'zh' | 'en' | 'both';

export interface MotionTheme {
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  gridDot: string;
  line: string;
  lineStrong: string;
  text1: string;
  text2: string;
  text3: string;
  accent: string;
  accentSoft: string;
  accentGlow: string;
  secondary: string;
  warn: string;
  danger: string;
  allowGlow: boolean;
}

export interface SceneContext {
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  width: number;
  height: number;
  t: number; // 0..1 loop progress
  theme: MotionTheme;
  labels: LabelMode;
  params?: Record<string, unknown>;
  /** True on unflipped SM-2 flashcards to hide term titles in canvas metadata */
  hideTitle?: boolean;
}

export type Scene = (s: SceneContext) => void;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [61, 220, 151];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, tIn: number) => {
    let t = tIn;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (1..21).
 */
export function contrastRatioHex(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const l1 = relativeLuminance(r1, g1, b1);
  const l2 = relativeLuminance(r2, g2, b2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHT_ACCENT_CACHE = new Map<string, string>();
const LIGHT_PAPER_BG = '#F2EFE7';

/**
 * Preserves luminous domain neon accents in dark mode while automatically deepening
 * hue-faithful mineral tones in light mode to guarantee >= 5.0:1 WCAG AA contrast
 * on warm archival paper (#F2EFE7 / #FAF8F3 / #F7F5EF).
 */
export function resolveReadableAccent(hex: string, mode: 'dark' | 'light'): string {
  if (mode === 'dark') return hex;
  const cached = LIGHT_ACCENT_CACHE.get(hex);
  if (cached) return cached;

  const [r, g, b] = parseHexRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const sat = Math.min(0.88, Math.max(s, 0.56));
  const targetRatio = 5.0;

  let lo = 0.08;
  let hi = Math.min(l, 0.48);
  let best = rgbToHex(...hslToRgb(h, sat, lo));

  // Binary search highest lightness that still hits >= 5.0:1 on #F2EFE7
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const candidate = rgbToHex(...hslToRgb(h, sat, mid));
    if (contrastRatioHex(candidate, LIGHT_PAPER_BG) >= targetRatio) {
      best = candidate;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  LIGHT_ACCENT_CACHE.set(hex, best);
  return best;
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

/**
 * Matches Section 6.2 motion visual spec verbatim:
 * - Dark bg #07080B, Light bg #F7F5EF
 * - Dot grid spacing 24px, opacity 0.06
 * - Glow (shadowBlur 12) in dark theme only
 * - Automatic mineral-ink accent deepening in light theme for >= 5.0:1 readability
 */
export function createMotionTheme(mode: 'dark' | 'light', accentHex: string): MotionTheme {
  if (mode === 'light') {
    const readableAccent = resolveReadableAccent(accentHex, 'light');
    return {
      mode: 'light',
      bg: '#F7F5EF',
      surface: '#FFFFFF',
      gridDot: 'rgba(20, 20, 24, 0.06)',
      line: 'rgba(20, 20, 24, 0.16)',
      lineStrong: 'rgba(20, 20, 24, 0.36)',
      text1: '#141418',
      text2: '#484852',
      text3: '#63636D',
      accent: readableAccent,
      accentSoft: hexToRgba(readableAccent, 0.14),
      accentGlow: hexToRgba(readableAccent, 0.32),
      secondary: '#4B5563',
      warn: '#9A4407',
      danger: '#B4232C',
      allowGlow: false,
    };
  }

  return {
    mode: 'dark',
    bg: '#07080B',
    surface: '#0E1118',
    gridDot: 'rgba(255, 255, 255, 0.06)',
    line: 'rgba(255, 255, 255, 0.11)',
    lineStrong: 'rgba(255, 255, 255, 0.28)',
    text1: '#ECEDEF',
    text2: '#9298A3',
    text3: '#5A606B',
    accent: accentHex,
    accentSoft: hexToRgba(accentHex, 0.16),
    accentGlow: hexToRgba(accentHex, 0.65),
    secondary: '#9CA3AF',
    warn: '#FFB547',
    danger: '#FF6B6B',
    allowGlow: true,
  };
}

/* ==========================================================================
   Math & Easing Helpers (Strict Loop Continuity & Section 2.6 Easings)
   ========================================================================== */

export function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Normalizes t so t = 1 maps strictly to exact 0, guaranteeing identical
 * draw-call sequences at t = 0 and t = 1 (Section 6.2 & 13.1).
 */
export function loopT(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const w = ((t % 1) + 1) % 1;
  return w >= 1 - 1e-7 || w <= 1e-7 ? 0 : w;
}

/**
 * Primary expo-out easing matching cubic-bezier(0.22, 1, 0.36, 1)
 */
export function easeOut(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3.6);
}

/**
 * Camera-style smooth in-out easing matching cubic-bezier(0.83, 0, 0.17, 1)
 */
export function easeInOut(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Damped spring step response (stiffness 170, damping 26, mass 1 — Section 2.6)
 */
export function springEase(t: number): number {
  const x = clamp(t, 0, 1);
  if (x === 0 || x === 1) return x;
  const omega = Math.sqrt(170);
  const zeta = 26 / (2 * omega); // ~0.997 critically damped crisp response
  const tau = x * 0.85;
  return clamp(1 - Math.exp(-zeta * omega * tau) * (1 + zeta * omega * tau), 0, 1);
}

/**
 * Returns local progress [0..1] within [start, end]
 */
export function phaseT(t: number, start: number, end: number): number {
  const lt = loopT(t);
  if (lt <= start) return 0;
  if (lt >= end) return 1;
  return (lt - start) / Math.max(1e-5, end - start);
}

/**
 * Smooth periodic wave 0 -> 1 -> 0 over full loop [0, 1] (zero discontinuity at seam)
 */
export function pingPongEase(t: number): number {
  const lt = loopT(t);
  return 0.5 - 0.5 * Math.cos(lt * Math.PI * 2);
}

/**
 * Rises smoothly during [0, peakEnd], holds, then returns smoothly to 0 during [returnStart, 1]
 */
export function loopEnvelope(t: number, riseEnd = 0.72, returnStart = 0.86): number {
  const lt = loopT(t);
  if (lt <= riseEnd) return easeOut(lt / Math.max(1e-4, riseEnd));
  if (lt < returnStart) return 1;
  return 1 - easeInOut((lt - returnStart) / Math.max(1e-4, 1 - returnStart));
}

/* ==========================================================================
   Core Drawing Primitives (Editorial Minimalism — Section 6.2)
   ========================================================================== */

export function formatLabel(zh: string, en: string, mode: LabelMode): string {
  if (mode === 'zh') return zh;
  if (mode === 'en') return en;
  if (!en || zh === en) return zh;
  return `${zh} · ${en}`;
}

export function fontSans(size = 12, weight = 500): string {
  return `${weight} ${size}px "Roboto", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif`;
}

export function fontMono(size = 10, weight = 500): string {
  return `${weight} ${size}px "Roboto", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif`;
}

export function drawBackdrop(s: SceneContext): void {
  const { ctx, width, height, theme } = s;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // 24px subtle dot matrix grid at 0.06 opacity (Section 6.2)
  const step = 24;
  ctx.fillStyle = theme.gridDot;
  for (let y = step * 0.5; y < height; y += step) {
    for (let x = step * 0.5; x < width; x += step) {
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
}

export function withGlow(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  theme: MotionTheme,
  color: string,
  draw: () => void,
  blur = 12
): void {
  ctx.save();
  if (theme.allowGlow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  draw();
  ctx.restore();
}

export function drawBox(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill?: string;
    stroke?: string;
    lineWidth?: number;
    dashed?: number[];
  } = {}
): void {
  ctx.save();
  if (opts.dashed) ctx.setLineDash(opts.dashed);
  if (opts.fill) {
    ctx.fillStyle = opts.fill;
    ctx.fillRect(x, y, w, h);
  }
  if (opts.stroke) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth ?? 1;
    ctx.strokeRect(x, y, w, h);
  }
  ctx.restore();
}

/**
 * Slender triangular arrowhead matching Section 6.2
 */
export function drawArrow(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 1.5,
  headLen = 8
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(angle) * headLen * 0.7, y2 - Math.sin(angle) * headLen * 0.7);
  ctx.stroke();

  // Slender triangle head
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLen * Math.cos(angle - 0.3),
    y2 - headLen * Math.sin(angle - 0.3)
  );
  ctx.lineTo(
    x2 - headLen * Math.cos(angle + 0.3),
    y2 - headLen * Math.sin(angle + 0.3)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a 1px leader line + crisp label positioned cleanly without clipping
 */
export function drawCallout(
  s: SceneContext,
  anchorX: number,
  anchorY: number,
  labelX: number,
  labelY: number,
  zh: string,
  en: string,
  opts: {
    highlight?: boolean;
    align?: CanvasTextAlign;
  } = {}
): void {
  const { ctx, theme, labels, width, height } = s;
  const text = formatLabel(zh, en, labels);
  const lx = clamp(labelX, 14, width - 14);
  const ly = clamp(labelY, 18, height - 12);
  const color = opts.highlight ? theme.accent : theme.text2;

  ctx.save();
  // 1px leader line
  ctx.strokeStyle = opts.highlight ? hexToRgba(theme.accent, 0.65) : theme.lineStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(lx, ly + (ly < anchorY ? 4 : -4));
  ctx.stroke();

  // Anchor pinpoint
  ctx.fillStyle = opts.highlight ? theme.accent : theme.text2;
  ctx.beginPath();
  ctx.arc(anchorX, anchorY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = labels === 'en' ? fontSans(11, 500) : fontSans(12, 500);
  ctx.fillStyle = color;
  ctx.textAlign = opts.align ?? (lx < anchorX ? 'right' : lx > anchorX ? 'left' : 'center');
  ctx.textBaseline = ly < anchorY ? 'bottom' : 'top';
  ctx.fillText(text, lx, ly);
  ctx.restore();
}

export function drawCornerMeta(
  s: SceneContext,
  leftZh: string,
  leftEn: string,
  rightText?: string
): void {
  const { ctx, width, theme, labels } = s;
  ctx.save();
  ctx.font = fontMono(10, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (s.hideTitle) {
    ctx.fillText(
      formatLabel('视觉盲测 · 观察动态原理', 'VISUAL RECALL · OBSERVE THE MECHANISM', labels),
      16,
      12
    );
    ctx.restore();
    return;
  }

  ctx.fillText(formatLabel(leftZh, leftEn, labels), 16, 12);

  if (rightText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    ctx.fillText(rightText, width - 16, 12);
  }
  ctx.restore();
}

export function drawPillTag(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  color: string,
  bg: string,
  fontSize = 11
): void {
  ctx.save();
  ctx.font = fontSans(fontSize, 500);
  const tw = Math.max(24, text.length * fontSize * 0.72 + 14);
  const th = fontSize + 8;
  ctx.fillStyle = bg;
  ctx.fillRect(cx - tw * 0.5, cy - th * 0.5, tw, th);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - tw * 0.5, cy - th * 0.5, tw, th);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}
