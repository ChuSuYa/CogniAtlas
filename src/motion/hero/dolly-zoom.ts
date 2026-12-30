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

/**
 * A-class Hero Scene 01: Dolly Zoom (Vertigo Effect)
 * Left: Top-down film set showing camera dollying back while focal length increases (FOV narrows).
 * Right: Live monitor frame where foreground subject keeps constant size while background perspective warps.
 */
export const dollyZoomScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const z = pingPongEase(t); // 0 = close wide-angle (24mm), 1 = far telephoto (85mm), smoothly returns
  const focalMm = Math.round(lerp(24, 85, z));

  drawCornerMeta(s, '滑动变焦 · 眩晕镜头', 'DOLLY ZOOM · VERTIGO', `${focalMm}mm`);

  const pad = 18;
  const topY = 36;
  const panelH = height - topY - 28;
  const gap = 14;
  const panelW = (width - pad * 2 - gap) * 0.5;
  const leftX = pad;
  const rightX = pad + panelW + gap;

  // =========================================================================
  // LEFT PANEL: Top-Down Film Set (Camera Dolly Track + Narrowing FOV Cone)
  // =========================================================================
  drawBox(ctx, leftX, topY, panelW, panelH, { fill: theme.surface, stroke: theme.line });

  const setCx = leftX + panelW * 0.5;
  const bgWallY = topY + panelH * 0.16;
  const subjY = topY + panelH * 0.44;
  const camY = topY + panelH * lerp(0.66, 0.88, z); // Camera dollies backward
  const distToSubj = Math.max(10, camY - subjY);

  // Maintain constant subject half-width inside frustum -> halfFov scales inversely with distance!
  const targetHalfSubj = 15;
  const tanHalfFov = targetHalfSubj / distToSubj;

  // Track rail
  ctx.save();
  ctx.strokeStyle = theme.lineStrong;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(setCx, topY + panelH * 0.62);
  ctx.lineTo(setCx, topY + panelH * 0.92);
  ctx.stroke();
  ctx.setLineDash([]);

  // Background wall width visible inside frustum shrinks as FOV narrows
  const distToBg = camY - bgWallY;
  const bgVisibleHalf = Math.min(panelW * 0.44, distToBg * tanHalfFov);

  // Full background wall
  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX + 16, bgWallY);
  ctx.lineTo(leftX + panelW - 16, bgWallY);
  ctx.stroke();

  // FOV Frustum Cone
  ctx.fillStyle = theme.accentSoft;
  ctx.beginPath();
  ctx.moveTo(setCx, camY);
  ctx.lineTo(setCx - bgVisibleHalf, bgWallY);
  ctx.lineTo(setCx + bgVisibleHalf, bgWallY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = hexToRgba(theme.accent, 0.72);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(setCx, camY);
  ctx.lineTo(setCx - bgVisibleHalf, bgWallY);
  ctx.moveTo(setCx, camY);
  ctx.lineTo(setCx + bgVisibleHalf, bgWallY);
  ctx.stroke();

  // Highlighted background span captured by lens
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(setCx - bgVisibleHalf, bgWallY);
    ctx.lineTo(setCx + bgVisibleHalf, bgWallY);
    ctx.stroke();
  }, 10);

  // Subject silhouette (fixed on set)
  ctx.fillStyle = theme.text1;
  ctx.beginPath();
  ctx.arc(setCx, subjY, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Moving Dolly Camera
  withGlow(ctx, theme, theme.accent, () => {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(setCx - 7, camY - 5, 14, 10);
  }, 10);

  ctx.font = fontMono(8.5, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'left';
  ctx.fillText(formatLabel('俯视 · 后退 + 变焦', 'SET TOP-DOWN', labels), leftX + 2, topY + panelH + 14);
  ctx.restore();

  // =========================================================================
  // RIGHT PANEL: Camera Viewfinder (Subject Constant, Background Stretches!)
  // =========================================================================
  ctx.save();
  drawBox(ctx, rightX, topY, panelW, panelH, { fill: theme.surface, stroke: theme.line });
  ctx.beginPath();
  ctx.rect(rightX + 1, topY + 1, panelW - 2, panelH - 2);
  ctx.clip();

  const monCx = rightX + panelW * 0.5;
  const monCy = topY + panelH * 0.52;

  // Perspective corridor rectangles expanding dramatically as telephoto magnifies background
  const bgScale = lerp(0.36, 1.08, z);
  for (let i = 1; i <= 5; i++) {
    const f = (i / 5) * bgScale;
    const rw = panelW * (0.28 + f * 0.65);
    const rh = panelH * (0.22 + f * 0.62);
    ctx.strokeStyle = hexToRgba(theme.text2, 0.14 + (i / 5) * 0.24);
    ctx.lineWidth = 1;
    ctx.strokeRect(monCx - rw * 0.5, monCy - rh * 0.5, rw, rh);
  }

  // Perspective corner lines radiating from vanishing point
  ctx.strokeStyle = theme.line;
  ctx.beginPath();
  ctx.moveTo(rightX, topY);
  ctx.lineTo(monCx, monCy);
  ctx.moveTo(rightX + panelW, topY);
  ctx.lineTo(monCx, monCy);
  ctx.moveTo(rightX, topY + panelH);
  ctx.lineTo(monCx, monCy);
  ctx.moveTo(rightX + panelW, topY + panelH);
  ctx.lineTo(monCx, monCy);
  ctx.stroke();

  // Foreground Hero (STRICTLY CONSTANT SIZE throughout entire loop!)
  const headR = Math.min(panelW, panelH) * 0.095;
  const shoulderW = headR * 3.1;
  const shoulderH = headR * 2.1;

  withGlow(ctx, theme, theme.accent, () => {
    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.8;
    // Head
    ctx.beginPath();
    ctx.arc(monCx, monCy - headR * 0.55, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Shoulders
    ctx.beginPath();
    ctx.moveTo(monCx - shoulderW * 0.5, monCy + shoulderH);
    ctx.quadraticCurveTo(monCx, monCy + headR * 0.15, monCx + shoulderW * 0.5, monCy + shoulderH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, 12);

  // Subtle viewfinder corner marks
  ctx.strokeStyle = theme.text3;
  ctx.lineWidth = 1;
  const m = 10;
  ctx.beginPath();
  ctx.moveTo(rightX + 8, topY + 8 + m);
  ctx.lineTo(rightX + 8, topY + 8);
  ctx.lineTo(rightX + 8 + m, topY + 8);
  ctx.moveTo(rightX + panelW - 8 - m, topY + 8);
  ctx.lineTo(rightX + panelW - 8, topY + 8);
  ctx.lineTo(rightX + panelW - 8, topY + 8 + m);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.font = fontMono(8.5, 500);
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'right';
  ctx.fillText(
    formatLabel('画面 · 主体等大 / 背景拉伸', 'FRAME · CONSTANT SUBJECT', labels),
    rightX + panelW - 2,
    topY + panelH + 14
  );
  ctx.restore();
};
