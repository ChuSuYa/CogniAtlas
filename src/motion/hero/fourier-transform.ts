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
 * A-class Hero Scene 14: Fourier Transform (Epicycles -> Time Wave -> Frequency Spectrum)
 * Rotating phasor circles (1f, 3f, 5f odd harmonics) synthesize a composite square-like wave
 * while displaying its exact frequency-domain spectral spikes on the right.
 */
export const fourierTransformScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  drawCornerMeta(s, '傅里叶变换', 'FOURIER TRANSFORM · F(ω)', '1f + 3f + 5f');

  const harmonics = [1, 3, 5];
  const baseR = Math.min(width * 0.13, height * 0.24);
  const epiCx = width * 0.2;
  const epiCy = height * 0.54;
  const theta0 = t * Math.PI * 2;

  // 1. Draw rotating epicycle phasor chain
  let x = epiCx;
  let y = epiCy;
  ctx.save();
  harmonics.forEach((n, idx) => {
    const r = baseR * (4 / (Math.PI * n)) * 0.78;
    ctx.strokeStyle = idx === 0 ? theme.lineStrong : hexToRgba(theme.accent, 0.42);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    const angle = n * theta0;
    const nx = x + Math.cos(angle) * r;
    const ny = y + Math.sin(angle) * r;

    ctx.strokeStyle = idx === 0 ? theme.text2 : theme.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();

    x = nx;
    y = ny;
  });

  // Glowing epicycle pen tip
  withGlow(ctx, theme, theme.accent, () => {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }, 12);

  // 2. Time-Domain Composite Waveform in center
  const waveX0 = width * 0.38;
  const waveW = width * 0.36;
  ctx.strokeStyle = hexToRgba(theme.accent, 0.45);
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(waveX0, y);
  ctx.stroke();
  ctx.setLineDash([]);

  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    const samples = 72;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const phi = theta0 - u * Math.PI * 2;
      let sy = epiCy;
      for (const n of harmonics) {
        const r = baseR * (4 / (Math.PI * n)) * 0.78;
        sy += Math.sin(n * phi) * r;
      }
      const sx = waveX0 + u * waveW;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }, 10);

  // 3. Frequency-Domain Spectrum Spikes on Right
  const specX = width * 0.79;
  const specW = width * 0.17;
  const specBaseY = height * 0.74;
  const specH = height * 0.42;

  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(specX, specBaseY);
  ctx.lineTo(specX + specW, specBaseY);
  ctx.stroke();

  harmonics.forEach((n, idx) => {
    const bx = specX + ((idx + 0.5) / harmonics.length) * specW;
    const amp = (1 / n) * specH;
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, specBaseY);
      ctx.lineTo(bx, specBaseY - amp);
      ctx.stroke();
    }, 8);

    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.text2;
    ctx.textAlign = 'center';
    ctx.fillText(`${n}f`, bx, specBaseY + 12);
  });

  // Bottom captions
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.fillText(formatLabel('旋转矢量', 'PHASORS', labels), epiCx, height - 14);
  ctx.fillText(formatLabel('时域合成波 f(t)', 'TIME DOMAIN', labels), waveX0 + waveW * 0.5, height - 14);
  ctx.fillStyle = theme.accent;
  ctx.fillText(formatLabel('频域谱 F(ω)', 'SPECTRUM', labels), specX + specW * 0.5, height - 14);
  ctx.restore();
};
