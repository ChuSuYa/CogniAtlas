import {
  drawBackdrop,
  drawBox,
  drawCallout,
  drawCornerMeta,
  easeOut,
  formatLabel,
  hexToRgba,
  lerp,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 07: Ray Tracing & Global Illumination (Cornell Box Cross-Section)
 * Primary ray shoots from camera -> hits sphere -> bounces diffuse GI ray off warm left wall
 * and shadow ray toward ceiling area light, demonstrating color bleeding and indirect bounce.
 */
export const raytracingGiScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const bounceStage = t < 0.33 ? 1 : t < 0.66 ? 2 : 3;
  drawCornerMeta(
    s,
    '光线追踪与全局光照',
    'RAY TRACING & GI',
    formatLabel(`弹射 ${bounceStage}/3`, `BOUNCE ${bounceStage}/3`, labels)
  );

  // Cornell Box room bounds
  const roomW = Math.min(width * 0.56, 250);
  const roomH = Math.min(height * 0.66, 175);
  const rx = width * 0.56 - roomW * 0.5;
  const ry = height * 0.52 - roomH * 0.5;

  // Room interior
  drawBox(ctx, rx, ry, roomW, roomH, {
    fill: theme.surface,
    stroke: theme.lineStrong,
    lineWidth: 1.2,
  });

  // Left colored wall (warm coral) & right wall (cool cyan) for classic GI color bleeding
  const warmWall = '#FF6B6B';
  ctx.save();
  ctx.strokeStyle = warmWall;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx, ry + roomH);
  ctx.stroke();

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx + roomW, ry);
  ctx.lineTo(rx + roomW, ry + roomH);
  ctx.stroke();

  // Ceiling Area Light
  const lightX1 = rx + roomW * 0.34;
  const lightX2 = rx + roomW * 0.66;
  withGlow(ctx, theme, '#FFFFFF', () => {
    ctx.strokeStyle = theme.mode === 'dark' ? '#FFFFFF' : '#141418';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(lightX1, ry + 2);
    ctx.lineTo(lightX2, ry + 2);
    ctx.stroke();
  }, 12);

  // Central Sphere
  const spX = rx + roomW * 0.52;
  const spY = ry + roomH * 0.64;
  const spR = Math.min(roomW, roomH) * 0.2;

  // GI warm color bleed tint on left hemisphere of sphere as bounce 2-3 completes
  const giStrength = t > 0.45 ? Math.min(1, (t - 0.45) / 0.35) * (t > 0.88 ? (1 - t) / 0.12 : 1) : 0;
  const spGrad = ctx.createRadialGradient(
    spX - spR * 0.45,
    spY - spR * 0.25,
    spR * 0.1,
    spX,
    spY,
    spR
  );
  spGrad.addColorStop(0, hexToRgba(warmWall, 0.18 + giStrength * 0.52));
  spGrad.addColorStop(0.6, hexToRgba(theme.accent, 0.14));
  spGrad.addColorStop(1, theme.surface);
  ctx.fillStyle = spGrad;
  ctx.beginPath();
  ctx.arc(spX, spY, spR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.text2;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Camera eye on left outside room
  const camX = rx - Math.min(68, width * 0.16);
  const camY = ry + roomH * 0.56;
  ctx.fillStyle = theme.text1;
  ctx.fillRect(camX - 7, camY - 5, 14, 10);

  // Key hit points along ray path
  const hit1X = spX - spR * 0.82;
  const hit1Y = spY - spR * 0.24;
  const hitWallX = rx + 2;
  const hitWallY = ry + roomH * 0.38;
  const hitLightX = rx + roomW * 0.5;
  const hitLightY = ry + 3;

  const drawRaySeg = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    progress: number,
    color: string
  ) => {
    if (progress <= 0) return;
    const p = easeOut(Math.min(1, progress));
    const ex = lerp(x1, x2, p);
    const ey = lerp(y1, y2, p);
    withGlow(ctx, theme, color, () => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ex, ey, 3, 0, Math.PI * 2);
      ctx.fill();
    }, 10);
  };

  // Phase 1: Primary camera ray (0..0.33)
  const p1 = t < 0.88 ? Math.min(1, t / 0.3) : Math.max(0, (1 - t) / 0.12);
  drawRaySeg(camX + 7, camY, hit1X, hit1Y, p1, theme.accent);

  // Phase 2: Indirect diffuse GI bounce to warm wall (0.33..0.66)
  const p2 = t > 0.3 ? (t < 0.88 ? Math.min(1, (t - 0.3) / 0.28) : Math.max(0, (1 - t) / 0.12)) : 0;
  drawRaySeg(hit1X, hit1Y, hitWallX, hitWallY, p2, warmWall);

  // Phase 3: Bounce from warm wall up to ceiling area light (0.6..0.88)
  const p3 = t > 0.58 ? (t < 0.88 ? Math.min(1, (t - 0.58) / 0.26) : Math.max(0, (1 - t) / 0.12)) : 0;
  drawRaySeg(hitWallX, hitWallY, hitLightX, hitLightY, p3, theme.warn);
  ctx.restore();

  drawCallout(s, camX, camY, camX, camY + 34, '主视线', 'Primary Ray', { align: 'center' });
  drawCallout(s, hitWallX, hitWallY, rx - 14, ry + 18, '间接红墙溢色', 'GI Color Bleed', {
    highlight: bounceStage >= 2,
    align: 'right',
  });
};
