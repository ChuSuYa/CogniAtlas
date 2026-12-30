import {
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  fontMono,
  formatLabel,
  hexToRgba,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 11: Three-Point Lighting (Key + Fill + Back/Rim)
 * Left: Top-down studio lighting plan switching on Key (45°), Fill (opposite soft), and Backlight (rim) progressively.
 * Right: Live lit studio portrait sphere showing how each lamp sculpts shadow, fill, and separation rim.
 */
export const threePointLightingScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const keyOn = t >= 0.08 && t < 0.94;
  const fillOn = t >= 0.36 && t < 0.94;
  const rimOn = t >= 0.64 && t < 0.94;

  const statusZh = rimOn ? '主光 + 辅光 + 轮廓光' : fillOn ? '主光 + 辅光' : keyOn ? '仅主光 (高反差)' : '环境暗场';
  const statusEn = rimOn ? 'KEY + FILL + RIM' : fillOn ? 'KEY + FILL' : keyOn ? 'KEY ONLY' : 'AMBIENT';
  drawCornerMeta(s, '三点布光', 'THREE-POINT LIGHTING', formatLabel(statusZh, statusEn, labels));

  const pad = 20;
  const topY = 38;
  const panelH = height - topY - 26;
  const gap = 14;
  const panelW = (width - pad * 2 - gap) * 0.5;
  const leftX = pad;
  const rightX = pad + panelW + gap;

  // LEFT: Top-down Studio Plan
  drawBox(ctx, leftX, topY, panelW, panelH, { fill: theme.surface, stroke: theme.line });
  const scx = leftX + panelW * 0.5;
  const scy = topY + panelH * 0.5;
  const rad = Math.min(panelW, panelH) * 0.36;

  const lamps = [
    {
      on: keyOn,
      x: scx - rad * 0.82,
      y: scy + rad * 0.72,
      zh: '主光',
      en: 'KEY',
      col: '#FFB547',
      coneSpread: 0.24,
    },
    {
      on: fillOn,
      x: scx + rad * 0.85,
      y: scy + rad * 0.55,
      zh: '辅光',
      en: 'FILL',
      col: '#4CC9F0',
      coneSpread: 0.34,
    },
    {
      on: rimOn,
      x: scx + rad * 0.35,
      y: scy - rad * 0.92,
      zh: '轮廓光',
      en: 'RIM',
      col: '#ECEDEF',
      coneSpread: 0.2,
    },
  ];

  ctx.save();
  // Camera at bottom center
  ctx.fillStyle = theme.text2;
  ctx.fillRect(scx - 6, topY + panelH - 16, 12, 8);

  for (const lamp of lamps) {
    const aim = Math.atan2(scy - lamp.y, scx - lamp.x);
    if (lamp.on) {
      ctx.fillStyle = hexToRgba(lamp.col, 0.14);
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(lamp.x + Math.cos(aim - lamp.coneSpread) * rad * 1.15, lamp.y + Math.sin(aim - lamp.coneSpread) * rad * 1.15);
      ctx.lineTo(lamp.x + Math.cos(aim + lamp.coneSpread) * rad * 1.15, lamp.y + Math.sin(aim + lamp.coneSpread) * rad * 1.15);
      ctx.closePath();
      ctx.fill();
    }
    const drawLamp = () => {
      ctx.fillStyle = lamp.on ? lamp.col : theme.surface;
      ctx.strokeStyle = lamp.on ? lamp.col : theme.lineStrong;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };
    if (lamp.on) withGlow(ctx, theme, lamp.col, drawLamp, 10);
    else drawLamp();

    ctx.font = fontMono(8, 500);
    ctx.fillStyle = lamp.on ? lamp.col : theme.text3;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel(lamp.zh, lamp.en, labels), lamp.x, lamp.y + (lamp.y < scy ? -10 : 14));
  }

  // Subject in studio center
  ctx.fillStyle = theme.text1;
  ctx.beginPath();
  ctx.arc(scx, scy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // RIGHT: Lit Sphere Preview demonstrating sculpted shading
  drawBox(ctx, rightX, topY, panelW, panelH, { fill: '#07080B', stroke: theme.line });
  const pcx = rightX + panelW * 0.5;
  const pcy = topY + panelH * 0.5;
  const pr = Math.min(panelW, panelH) * 0.34;

  ctx.save();
  // Base dark silhouette
  ctx.fillStyle = '#12151D';
  ctx.beginPath();
  ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
  ctx.fill();

  // Clip sphere interior for additive studio lamps
  ctx.beginPath();
  ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
  ctx.clip();

  if (keyOn) {
    const keyGrad = ctx.createRadialGradient(
      pcx - pr * 0.45,
      pcy - pr * 0.32,
      pr * 0.05,
      pcx - pr * 0.2,
      pcy - pr * 0.1,
      pr * 1.15
    );
    keyGrad.addColorStop(0, 'rgba(255, 224, 168, 0.92)');
    keyGrad.addColorStop(0.55, 'rgba(255, 181, 71, 0.42)');
    keyGrad.addColorStop(1, 'rgba(255, 181, 71, 0)');
    ctx.fillStyle = keyGrad;
    ctx.fillRect(pcx - pr, pcy - pr, pr * 2, pr * 2);
  }

  if (fillOn) {
    const fillGrad = ctx.createRadialGradient(
      pcx + pr * 0.55,
      pcy + pr * 0.25,
      pr * 0.05,
      pcx + pr * 0.3,
      pcy + pr * 0.1,
      pr * 1.1
    );
    fillGrad.addColorStop(0, 'rgba(76, 201, 240, 0.42)');
    fillGrad.addColorStop(1, 'rgba(76, 201, 240, 0)');
    ctx.fillStyle = fillGrad;
    ctx.fillRect(pcx - pr, pcy - pr, pr * 2, pr * 2);
  }
  ctx.restore();

  // Rim separation arc along top-right contour when backlight is active
  if (rimOn) {
    withGlow(ctx, theme, '#FFFFFF', () => {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pcx, pcy, pr, -Math.PI * 0.55, Math.PI * 0.08);
      ctx.stroke();
    }, 12);
  }

  ctx.save();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'left';
  ctx.fillText(formatLabel('俯视灯位图', 'LIGHTING PLOT', labels), leftX, topY + panelH + 14);
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accent;
  ctx.fillText(formatLabel('受光造型预览', 'SUBJECT SHADING', labels), rightX + panelW, topY + panelH + 14);
  ctx.restore();
};
