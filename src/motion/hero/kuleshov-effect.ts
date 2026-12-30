import {
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  fontMono,
  fontSans,
  formatLabel,
  hexToRgba,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 10: Kuleshov Effect
 * Identical neutral face juxtaposed with 3 different cutaway shots (Soup / Coffin / Child),
 * illustrating how editorial juxtaposition constructs distinct perceived emotion in the viewer's mind.
 */
export const kuleshovEffectScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const pairIdx = t < 0.333 ? 0 : t < 0.666 ? 1 : 2;
  const moods = [
    { cutZh: '热汤', cutEn: 'HOT SOUP', moodZh: '观众读出：饥饿', moodEn: 'PERCEIVED: HUNGER', col: '#FFB547' },
    { cutZh: '灵柩', cutEn: 'COFFIN', moodZh: '观众读出：悲恸', moodEn: 'PERCEIVED: GRIEF', col: '#7B8CFF' },
    { cutZh: '孩童', cutEn: 'CHILD', moodZh: '观众读出：温情', moodEn: 'PERCEIVED: WARMTH', col: '#3DDC97' },
  ];
  const cur = moods[pairIdx];

  drawCornerMeta(s, '库里肖夫效应', 'KULESHOV EFFECT', formatLabel(cur.moodZh, cur.moodEn, labels));

  const padX = 22;
  const gap = 14;
  const frameW = (width - padX * 2 - gap * 2) / 3;
  const frameH = Math.min(height * 0.48, frameW * 0.85);
  const frameY = height * 0.47 - frameH * 0.5;

  const drawNeutralFace = (x: number, y: number, w: number, h: number, active: boolean) => {
    drawBox(ctx, x, y, w, h, {
      fill: theme.surface,
      stroke: active ? cur.col : theme.lineStrong,
      lineWidth: active ? 1.6 : 1,
    });
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const r = Math.min(w, h) * 0.28;
    ctx.save();
    ctx.strokeStyle = theme.text1;
    ctx.lineWidth = 1.4;
    // Oval head
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.78, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Neutral eyes
    ctx.fillStyle = theme.text1;
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.14, 2, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.28, cy - r * 0.14, 2, 0, Math.PI * 2);
    ctx.fill();
    // Strictly flat neutral mouth (identical pixels every single time!)
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.24, cy + r * 0.34);
    ctx.lineTo(cx + r * 0.24, cy + r * 0.34);
    ctx.stroke();
    ctx.restore();
  };

  const drawCutaway = (x: number, y: number, w: number, h: number) => {
    withGlow(ctx, theme, cur.col, () => {
      drawBox(ctx, x, y, w, h, {
        fill: hexToRgba(cur.col, 0.14),
        stroke: cur.col,
        lineWidth: 1.6,
      });
    }, 10);

    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const u = Math.min(w, h) * 0.28;
    ctx.save();
    ctx.strokeStyle = cur.col;
    ctx.lineWidth = 1.6;
    if (pairIdx === 0) {
      // Steaming soup bowl
      ctx.beginPath();
      ctx.arc(cx, cy + 2, u, 0, Math.PI, false);
      ctx.closePath();
      ctx.stroke();
      for (const sx of [-u * 0.4, 0, u * 0.4]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx, cy - 4);
        ctx.quadraticCurveTo(cx + sx + 4, cy - u * 0.6, cx + sx, cy - u * 1.05);
        ctx.stroke();
      }
    } else if (pairIdx === 1) {
      // Minimalist hexagonal coffin silhouette
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.9, cy - u * 0.25);
      ctx.lineTo(cx - u * 0.35, cy - u * 0.6);
      ctx.lineTo(cx + u * 0.9, cy - u * 0.35);
      ctx.lineTo(cx + u * 0.9, cy + u * 0.35);
      ctx.lineTo(cx - u * 0.35, cy + u * 0.6);
      ctx.lineTo(cx - u * 0.9, cy + u * 0.25);
      ctx.closePath();
      ctx.stroke();
    } else {
      // Smiling child / flower sun emblem
      ctx.beginPath();
      ctx.arc(cx, cy, u * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + 2, u * 0.32, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Frame 1: Shot A (Neutral Face) -> Frame 2: Cutaway B -> Frame 3: Shot A' (Same Neutral Face, new aura!)
  const f1X = padX;
  const f2X = padX + frameW + gap;
  const f3X = padX + (frameW + gap) * 2;
  const subPhase = (t % 0.3333) / 0.3333;

  drawNeutralFace(f1X, frameY, frameW, frameH, subPhase < 0.33);
  drawCutaway(f2X, frameY, frameW, frameH);
  drawNeutralFace(f3X, frameY, frameW, frameH, subPhase >= 0.66);

  // Subtle emotional aura ring around Frame 3 only (same face, shifted perception!)
  if (subPhase >= 0.55) {
    withGlow(ctx, theme, cur.col, () => {
      ctx.strokeStyle = hexToRgba(cur.col, 0.75);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(f3X - 3, frameY - 3, frameW + 6, frameH + 6);
    }, 12);
  }

  // Plus & Equals connectors
  ctx.save();
  ctx.font = fontMono(14, 600);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', f1X + frameW + gap * 0.5, frameY + frameH * 0.5);
  ctx.fillText('=', f2X + frameW + gap * 0.5, frameY + frameH * 0.5);

  // Captions beneath each film frame (responsive font sizing prevents overlap in narrow previews)
  const compactCanvas = width < 400;
  ctx.font = fontSans(compactCanvas ? 8.5 : 10.5, 500);
  ctx.fillStyle = theme.text2;
  ctx.fillText(
    formatLabel(
      compactCanvas ? '镜头 A · 表情' : '镜头 A · 无表情脸',
      compactCanvas ? 'SHOT A' : 'SHOT A · NEUTRAL',
      labels
    ),
    f1X + frameW * 0.5,
    frameY + frameH + 18
  );
  ctx.fillStyle = cur.col;
  ctx.fillText(
    formatLabel(
      compactCanvas ? `B · ${cur.cutZh}` : `镜头 B · ${cur.cutZh}`,
      compactCanvas ? cur.cutEn : `SHOT B · ${cur.cutEn}`,
      labels
    ),
    f2X + frameW * 0.5,
    frameY + frameH + 18
  );
  ctx.fillStyle = theme.text1;
  ctx.fillText(
    formatLabel(
      compactCanvas ? '联结新情绪' : '同一张脸 → 新情绪',
      compactCanvas ? 'NEW MEANING' : 'PERCEIVED MEANING',
      labels
    ),
    f3X + frameW * 0.5,
    frameY + frameH + 18
  );
  ctx.restore();
};
