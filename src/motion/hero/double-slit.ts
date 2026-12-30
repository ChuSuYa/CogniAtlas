import {
  drawBackdrop,
  drawCornerMeta,
  fontMono,
  formatLabel,
  hexToRgba,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 13: Quantum Double-Slit Interference
 * Coherent plane wave strikes barrier with two narrow slits; secondary wavelets radiate
 * and superpose constructively & destructively onto the detector screen on the right.
 */
export const doubleSlitScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  drawCornerMeta(s, '双缝干涉', 'DOUBLE-SLIT INTERFERENCE', 'I(y) ∝ cos²(Δφ/2)');

  const barrierX = width * 0.34;
  const screenX = width * 0.82;
  const cy = height * 0.54;
  const slitSep = Math.min(height * 0.24, 54);
  const slit1Y = cy - slitSep * 0.5;
  const slit2Y = cy + slitSep * 0.5;
  const wavelength = 22;

  ctx.save();
  // Incoming coherent plane wave lines on left (periodically shifting by 1 wavelength over t in [0,1])
  const leftStart = 20;
  for (let x = leftStart + t * wavelength; x < barrierX - 2; x += wavelength) {
    ctx.strokeStyle = hexToRgba(theme.accent, 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x, height - 26);
    ctx.stroke();
  }

  // Clip region between barrier and detector screen for radiating circular wavelets
  ctx.save();
  ctx.beginPath();
  ctx.rect(barrierX, 34, screenX - barrierX, height - 56);
  ctx.clip();

  const maxR = Math.hypot(screenX - barrierX, height * 0.5);
  for (const sy of [slit1Y, slit2Y]) {
    for (let r = t * wavelength; r < maxR; r += wavelength) {
      const alpha = Math.max(0.08, 0.55 * (1 - r / maxR));
      ctx.strokeStyle = hexToRgba(theme.accent, alpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(barrierX, sy, r, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Opaque Double-Slit Barrier
  ctx.strokeStyle = theme.text1;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(barrierX, 36);
  ctx.lineTo(barrierX, slit1Y - 6);
  ctx.moveTo(barrierX, slit1Y + 6);
  ctx.lineTo(barrierX, slit2Y - 6);
  ctx.moveTo(barrierX, slit2Y + 6);
  ctx.lineTo(barrierX, height - 24);
  ctx.stroke();

  // Detector Screen & Interference Intensity Profile I(y) = cos^2(k * d * sin(theta) / 2) * envelope
  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(screenX, 36);
  ctx.lineTo(screenX, height - 24);
  ctx.stroke();

  const L = screenX - barrierX;
  const maxBar = Math.max(24, width - screenX - 18);

  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let y = 38; y <= height - 26; y += 2) {
      const dy = y - cy;
      const d1 = Math.hypot(L, y - slit1Y);
      const d2 = Math.hypot(L, y - slit2Y);
      const phaseDiff = ((d1 - d2) / wavelength) * Math.PI * 2;
      const envelope = Math.exp(-Math.pow(dy / (height * 0.36), 2));
      const intensity = Math.pow(Math.cos(phaseDiff * 0.5), 2) * envelope;
      const px = screenX + intensity * maxBar;
      if (y === 38) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);

      // Luminous bright fringe dots on the screen itself
      if (y % 4 === 0 && intensity > 0.2) {
        ctx.fillStyle = hexToRgba(theme.accent, intensity * 0.9);
        ctx.fillRect(screenX - 3, y - 1, 4, 3);
      }
    }
    ctx.stroke();
  }, 10);

  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.fillText(formatLabel('双缝屏障', 'DOUBLE SLIT', labels), barrierX, height - 10);
  ctx.fillStyle = theme.accent;
  ctx.fillText(formatLabel('明暗干涉条纹', 'FRINGES', labels), screenX + 8, height - 10);
  ctx.restore();
};
