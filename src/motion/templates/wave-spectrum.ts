import {
  drawBackdrop,
  drawCallout,
  drawCornerMeta,
  fontMono,
  formatLabel,
  hexToRgba,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * B-class Template: wave-spectrum
 * Supports Doppler moving-source wavefront compression and Harmonic Overtone Series decomposition.
 */
export const waveSpectrumScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const mode = String(params?.mode ?? 'doppler'); // 'doppler' | 'harmonics'
  const titleZh = String(params?.titleZh ?? '波形与频谱');
  const titleEn = String(params?.titleEn ?? 'WAVE & SPECTRUM');
  drawCornerMeta(s, titleZh, titleEn);

  if (mode === 'doppler') {
    const cy = height * 0.54;
    const travelX = width * 0.26 + Math.sin(t * Math.PI * 2) * (width * 0.16);
    const vx = Math.cos(t * Math.PI * 2) * 32; // source instantaneous velocity

    // Emit 7 concentric expanding rings whose centers lag behind the moving source
    const ringCount = 7;
    ctx.save();
    for (let i = 0; i < ringCount; i++) {
      const age = (i + t) / ringCount;
      const radius = 14 + age * Math.min(width, height) * 0.44;
      const originX = travelX - vx * age * 1.45;
      const alpha = Math.max(0.08, 1 - age * 0.85);
      ctx.strokeStyle = hexToRgba(theme.accent, alpha * 0.8);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(originX, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Moving emitter
    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(travelX, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }, 12);

    // Two stationary observers (left: stretched / redshift; right: compressed / blueshift)
    const leftObsX = width * 0.11;
    const rightObsX = width * 0.89;
    ctx.fillStyle = theme.text1;
    ctx.beginPath();
    ctx.arc(leftObsX, cy, 4, 0, Math.PI * 2);
    ctx.arc(rightObsX, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawCallout(s, leftObsX, cy, leftObsX + 12, cy - 42, '波长拉长 · 频降', 'Redshift λ↑', {
      align: 'left',
    });
    drawCallout(s, rightObsX, cy, rightObsX - 12, cy - 42, '波前压缩 · 频升', 'Blueshift λ↓', {
      highlight: true,
      align: 'right',
    });
  } else {
    // Harmonic overtone series: vibrating string modes 1f, 2f, 3f, 4f + spectrum bar readout on right
    const leftW = width * 0.62;
    const padX = 28;
    const padT = 42;
    const harmonics = 4;
    const rowH = (height - padT - 24) / harmonics;
    const phase = t * Math.PI * 2;

    for (let h = 1; h <= harmonics; h++) {
      const yMid = padT + (h - 0.5) * rowH;
      const amp = (rowH * 0.36) / Math.pow(h, 0.45);
      const active = Math.floor(t * harmonics) + 1 === h;

      // Baseline
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, yMid);
      ctx.lineTo(leftW, yMid);
      ctx.stroke();

      // Standing wave
      const drawWave = () => {
        ctx.strokeStyle = active ? theme.accent : theme.text2;
        ctx.lineWidth = active ? 1.8 : 1.2;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const sx = padX + u * (leftW - padX);
          const sy = yMid - Math.sin(u * Math.PI * h) * Math.cos(phase * h) * amp;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      };
      if (active) withGlow(ctx, theme, theme.accent, drawWave, 10);
      else drawWave();

      // Spectrum bar on the right
      const barX = leftW + 24;
      const maxBarW = Math.max(36, width - barX - 24);
      const energy = 1 / h;
      ctx.fillStyle = active ? theme.accent : hexToRgba(theme.accent, 0.35);
      ctx.fillRect(barX, yMid - 5, maxBarW * energy, 10);

      ctx.font = fontMono(9, 500);
      ctx.fillStyle = active ? theme.accent : theme.text3;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        formatLabel(`${h}f ${h === 1 ? '基频' : '泛音'}`, `${h}f`, labels),
        barX,
        yMid - 8
      );
    }
  }
};
