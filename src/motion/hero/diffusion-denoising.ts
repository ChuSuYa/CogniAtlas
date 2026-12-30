import {
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  fontMono,
  formatLabel,
  hexToRgba,
  lerp,
  loopT,
  pingPongEase,
  withGlow,
  type Scene,
} from '../kit';
import { createRng } from '../rng';

/**
 * A-class Hero Scene 06: Diffusion Reverse Denoising
 * 160 deterministic particles progressively denoise from pure Gaussian noise (t=T)
 * into a crisp geometric crystal emblem (t=0) and cycle seamlessly back.
 */
export const diffusionDenoisingScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  // Smooth ping-pong clarity: 0 = pure noise (T=1000), 1 = crisp denoised structure (T=0)
  const clarity = pingPongEase(t);
  const stepNum = Math.round((1 - clarity) * 1000);
  drawCornerMeta(
    s,
    '扩散逆向去噪',
    'DIFFUSION DENOISING',
    formatLabel(`步骤 ${String(stepNum).padStart(4, '0')}`, `STEP t=${String(stepNum).padStart(4, '0')}`, labels)
  );

  const frameSize = Math.min(width * 0.44, height * 0.62);
  const cx = width * 0.5;
  const cy = height * 0.52;
  const fx = cx - frameSize * 0.5;
  const fy = cy - frameSize * 0.5;

  drawBox(ctx, fx, fy, frameSize, frameSize, {
    fill: theme.surface,
    stroke: clarity > 0.7 ? theme.accent : theme.lineStrong,
    lineWidth: clarity > 0.7 ? 1.5 : 1,
  });

  // Deterministic particle targets forming an architectural diamond + inner ring
  const rng = createRng('diffusion-denoising-v1');
  const count = 150;
  const half = frameSize * 0.34;

  ctx.save();
  for (let i = 0; i < count; i++) {
    // Gaussian-like initial scattered noise inside box
    const nx = fx + (0.08 + rng() * 0.84) * frameSize;
    const ny = fy + (0.08 + rng() * 0.84) * frameSize;

    // Target structured shape: 60% diamond perimeter + 40% inner circle
    let tx: number;
    let ty: number;
    if (i < count * 0.6) {
      const u = (i / (count * 0.6)) * 4;
      const edge = Math.floor(u);
      const frac = u - edge;
      const corners: Array<[number, number]> = [
        [cx, cy - half],
        [cx + half, cy],
        [cx, cy + half],
        [cx - half, cy],
      ];
      const p0 = corners[edge % 4];
      const p1 = corners[(edge + 1) % 4];
      tx = lerp(p0[0], p1[0], frac);
      ty = lerp(p0[1], p1[1], frac);
    } else {
      const a = ((i - count * 0.6) / (count * 0.4)) * Math.PI * 2;
      tx = cx + Math.cos(a) * half * 0.46;
      ty = cy + Math.sin(a) * half * 0.46;
    }

    const px = lerp(nx, tx, clarity);
    const py = lerp(ny, ty, clarity);

    // Draw subtle residual noise subtraction vector during mid-denoising
    if (clarity > 0.15 && clarity < 0.85 && i % 8 === 0) {
      ctx.strokeStyle = hexToRgba(theme.warn, (1 - Math.abs(clarity - 0.5) * 2) * 0.45);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(lerp(px, tx, 0.38), lerp(py, ty, 0.38));
      ctx.stroke();
    }

    ctx.fillStyle = clarity > 0.65 ? theme.accent : hexToRgba(theme.text1, 0.45 + clarity * 0.5);
    ctx.beginPath();
    ctx.arc(px, py, lerp(1.5, 2.2, clarity), 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp final structural outline emerging near clarity = 1
  if (clarity > 0.55) {
    const lineAlpha = (clarity - 0.55) / 0.45;
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = hexToRgba(theme.accent, lineAlpha * 0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      ctx.lineTo(cx, cy + half);
      ctx.lineTo(cx - half, cy);
      ctx.closePath();
      ctx.stroke();
    }, 10);
  }

  // Bottom progress bar indicating reverse diffusion noise schedule
  const barW = Math.min(width * 0.64, 260);
  const barX = cx - barW * 0.5;
  const barY = fy + frameSize + 16;
  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, 5);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(barX, barY, barW * clarity, 5);

  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'left';
  ctx.fillText(formatLabel('纯高斯噪声 ε', 'NOISE x_T', labels), barX, barY - 4);
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accent;
  ctx.fillText(formatLabel('预测去噪结果 x₀', 'CLEAN x_0', labels), barX + barW, barY - 4);
  ctx.restore();
};
