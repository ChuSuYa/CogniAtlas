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
 * A-class Hero Scene 09: J-Cut & L-Cut (Split Audio-Visual Editing)
 * Upper preview monitor shows active Scene A / Scene B + active audio waveform source;
 * Lower dual timeline clearly highlights J-Cut (Audio B precedes Video B) in first half
 * and L-Cut (Audio A lingers under Video B) in second half.
 */
export const jlCutScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const isJCut = t < 0.5;
  const localT = isJCut ? t * 2 : (t - 0.5) * 2; // 0..1 within current mode

  // Video cuts at 0.50; J-Cut audio cuts early at 0.30; L-Cut audio cuts late at 0.70
  const videoCut = 0.5;
  const audioCut = isJCut ? 0.3 : 0.7;
  const activeVideo = localT < videoCut ? 'A' : 'B';
  const activeAudio = localT < audioCut ? 'A' : 'B';
  const isOverlapping = activeVideo !== activeAudio;

  drawCornerMeta(
    s,
    isJCut ? 'J 剪辑 · 声先于画' : 'L 剪辑 · 声延于画',
    isJCut ? 'J-CUT · AUDIO LEADS' : 'L-CUT · AUDIO TRAILS',
    `V:${activeVideo}  A:${activeAudio}`
  );

  // Upper compact Monitor Strip
  const padX = 24;
  const monY = 36;
  const monH = Math.max(48, height * 0.28);
  const monW = width - padX * 2;
  drawBox(ctx, padX, monY, monW, monH, {
    fill: theme.surface,
    stroke: isOverlapping ? theme.accent : theme.lineStrong,
    lineWidth: isOverlapping ? 1.4 : 1,
  });

  // Left half of monitor: Video Picture indicator; Right half: Live Audio Waveform
  const vidCol = activeVideo === 'A' ? theme.text2 : theme.accent;
  const audCol = activeAudio === 'A' ? theme.text2 : theme.warn;

  ctx.save();
  ctx.font = fontSans(12, 600);
  ctx.fillStyle = vidCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    formatLabel(
      activeVideo === 'A' ? '画面：场景 A (室内)' : '画面：场景 B (街道)',
      activeVideo === 'A' ? 'VIDEO: SCENE A' : 'VIDEO: SCENE B',
      labels
    ),
    padX + 14,
    monY + monH * 0.5
  );

  // Live audio bars on right half of monitor
  const waveStartX = padX + monW * 0.54;
  const waveW = monW * 0.42;
  ctx.strokeStyle = audCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const u = i / 32;
    const freq = activeAudio === 'A' ? 6 : 13;
    const amp = monH * 0.28 * Math.sin(u * Math.PI);
    const sy = monY + monH * 0.5 + Math.sin(u * freq + t * Math.PI * 8) * amp;
    if (i === 0) ctx.moveTo(waveStartX + u * waveW, sy);
    else ctx.lineTo(waveStartX + u * waveW, sy);
  }
  ctx.stroke();
  ctx.restore();

  // Lower Dual Timeline (V1 Video Track + A1 Audio Track)
  const labelW = 68;
  const tlX = padX + labelW;
  const tlW = width - tlX - padX;
  const trackY1 = monY + monH + 22;
  const trackH = Math.max(26, (height - trackY1 - 28) * 0.44);
  const trackY2 = trackY1 + trackH + 10;

  // Highlight overlap bridge showing the J or L shape!
  const overlapStart = Math.min(videoCut, audioCut);
  const overlapEnd = Math.max(videoCut, audioCut);
  const ox = tlX + overlapStart * tlW;
  const ow = (overlapEnd - overlapStart) * tlW;
  ctx.fillStyle = hexToRgba(theme.accent, isOverlapping ? 0.16 : 0.06);
  ctx.fillRect(ox, trackY1 - 4, ow, trackH * 2 + 18);

  // Track Labels
  ctx.save();
  ctx.font = fontMono(10, 600);
  ctx.fillStyle = theme.text2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatLabel('V1 画面', 'V1 VID', labels), tlX - 10, trackY1 + trackH * 0.5);
  ctx.fillText(formatLabel('A1 声音', 'A1 AUD', labels), tlX - 10, trackY2 + trackH * 0.5);

  // Video Clips A & B
  drawBox(ctx, tlX, trackY1, videoCut * tlW - 1, trackH, {
    fill: hexToRgba(theme.text2, 0.14),
    stroke: theme.lineStrong,
  });
  drawBox(ctx, tlX + videoCut * tlW + 1, trackY1, (1 - videoCut) * tlW - 1, trackH, {
    fill: theme.accentSoft,
    stroke: theme.accent,
  });

  // Audio Clips A & B
  drawBox(ctx, tlX, trackY2, audioCut * tlW - 1, trackH, {
    fill: hexToRgba(theme.text2, 0.12),
    stroke: theme.lineStrong,
  });
  drawBox(ctx, tlX + audioCut * tlW + 1, trackY2, (1 - audioCut) * tlW - 1, trackH, {
    fill: hexToRgba(theme.warn, 0.18),
    stroke: theme.warn,
  });

  // Clip captions
  ctx.font = fontMono(9, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.text1;
  ctx.fillText(formatLabel('画面一', 'CLIP A', labels), tlX + videoCut * tlW * 0.5, trackY1 + trackH * 0.5);
  ctx.fillText(formatLabel('画面二', 'CLIP B', labels), tlX + (videoCut + 0.5 * (1 - videoCut)) * tlW, trackY1 + trackH * 0.5);
  ctx.fillText(formatLabel('声音一', 'AUDIO A', labels), tlX + audioCut * tlW * 0.5, trackY2 + trackH * 0.5);
  ctx.fillText(formatLabel('声音二', 'AUDIO B', labels), tlX + (audioCut + 0.5 * (1 - audioCut)) * tlW, trackY2 + trackH * 0.5);

  // J / L step silhouette stroke tracing the staggered seam
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tlX + videoCut * tlW, trackY1);
    ctx.lineTo(tlX + videoCut * tlW, trackY1 + trackH + 5);
    ctx.lineTo(tlX + audioCut * tlW, trackY1 + trackH + 5);
    ctx.lineTo(tlX + audioCut * tlW, trackY2 + trackH);
    ctx.stroke();
  }, 10);

  // Playhead
  const headX = tlX + localT * tlW;
  ctx.strokeStyle = theme.text1;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(headX, trackY1 - 8);
  ctx.lineTo(headX, trackY2 + trackH + 6);
  ctx.stroke();
  ctx.restore();
};
