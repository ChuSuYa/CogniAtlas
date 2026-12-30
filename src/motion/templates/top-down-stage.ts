import {
  drawArrow,
  drawBackdrop,
  drawBox,
  drawCallout,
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

type StagePreset = '180-rule' | 'camera-moves' | 'dutch-thirds' | 'grav-lens';

/**
 * B-class Template: top-down-stage
 * Overhead cinematic blocking & optical ray diagrams (180° rule, camera moves, framing, gravitational lensing).
 */
export const topDownStageScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const preset = (params?.preset as StagePreset) ?? '180-rule';
  const titleZh = String(params?.titleZh ?? '片场俯视');
  const titleEn = String(params?.titleEn ?? 'TOP-DOWN STAGE');
  drawCornerMeta(s, titleZh, titleEn);

  const cx = width * 0.5;
  const cy = height * 0.54;
  const wave = pingPongEase(t);

  if (preset === '180-rule') {
    const ax = width * 0.32;
    const bx = width * 0.68;
    const r = Math.min(width, height) * 0.31;

    // 180-degree safe semicircle (bottom)
    ctx.save();
    ctx.fillStyle = hexToRgba(theme.accent, 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();

    // Forbidden zone cross-line
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(width * 0.12, cy);
    ctx.lineTo(width * 0.88, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Actors A & B
    ctx.fillStyle = theme.text1;
    ctx.beginPath();
    ctx.arc(ax, cy, 6, 0, Math.PI * 2);
    ctx.arc(bx, cy, 6, 0, Math.PI * 2);
    ctx.fill();

    // Camera moving smoothly along safe arc, briefly testing the forbidden side & returning
    const camAngle = lerp(0.22 * Math.PI, 0.78 * Math.PI, wave);
    const camX = cx + Math.cos(camAngle) * r;
    const camY = cy + Math.sin(camAngle) * r;

    // Camera frustum cone pointing at midpoint
    const aim = Math.atan2(cy - camY, cx - camX);
    ctx.fillStyle = hexToRgba(theme.accent, 0.16);
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(camX + Math.cos(aim - 0.32) * 76, camY + Math.sin(aim - 0.32) * 76);
    ctx.lineTo(camX + Math.cos(aim + 0.32) * 76, camY + Math.sin(aim + 0.32) * 76);
    ctx.closePath();
    ctx.fill();

    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(camX - 6, camY - 4, 12, 8);
    }, 10);
    ctx.restore();

    drawCallout(s, cx, cy, cx, cy - 40, '180° 视线轴线', 'Line of Action', {
      highlight: true,
      align: 'center',
    });
    drawCallout(s, camX, camY, width * 0.82, height * 0.84, '安全机位区', 'Safe Arc', {
      align: 'right',
    });
  } else if (preset === 'camera-moves') {
    // Cycles cleanly through Pan / Dolly / Truck along overhead track
    const seg = t < 0.33 ? 0 : t < 0.66 ? 1 : 2;
    const local = ((t % 0.3333) / 0.3333);
    const swing = Math.sin(local * Math.PI * 2);

    const subjX = cx;
    const subjY = height * 0.34;
    let camX = cx;
    let camY = height * 0.74;
    let aimAngle = -Math.PI * 0.5;

    if (seg === 0) {
      // Pan (rotate in place)
      aimAngle = -Math.PI * 0.5 + swing * 0.45;
    } else if (seg === 1) {
      // Dolly in/out
      camY = height * 0.74 - (0.5 - 0.5 * Math.cos(local * Math.PI * 2)) * 46;
    } else {
      // Truck left/right
      camX = cx + swing * 72;
    }

    // Track rail
    ctx.save();
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx - 88, height * 0.74);
    ctx.lineTo(cx + 88, height * 0.74);
    ctx.moveTo(cx, height * 0.54);
    ctx.lineTo(cx, height * 0.8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Subject
    drawBox(ctx, subjX - 16, subjY - 12, 32, 24, {
      fill: theme.surface,
      stroke: theme.text2,
      lineWidth: 1.4,
    });

    // Frustum cone
    ctx.fillStyle = theme.accentSoft;
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(camX + Math.cos(aimAngle - 0.3) * 86, camY + Math.sin(aimAngle - 0.3) * 86);
    ctx.lineTo(camX + Math.cos(aimAngle + 0.3) * 86, camY + Math.sin(aimAngle + 0.3) * 86);
    ctx.closePath();
    ctx.fill();

    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(camX, camY, 5, 0, Math.PI * 2);
      ctx.fill();
    }, 10);

    const namesZh = ['摇镜头 (Pan)', '推拉 (Dolly)', '横移 (Truck)'];
    const namesEn = ['PAN (ROTATE)', 'DOLLY (IN/OUT)', 'TRUCK (LATERAL)'];
    ctx.font = fontMono(10, 600);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel(namesZh[seg], namesEn[seg], labels), cx, height - 18);
    ctx.restore();
  } else if (preset === 'dutch-thirds') {
    // Viewfinder frame with rule-of-thirds grid smoothly tilting into Dutch angle and back
    const fw = Math.min(width * 0.58, 250);
    const fh = fw * 0.58;
    const tilt = Math.sin(t * Math.PI * 2) * 0.24; // ±14 deg Dutch tilt

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    drawBox(ctx, -fw * 0.5, -fh * 0.5, fw, fh, {
      fill: theme.surface,
      stroke: theme.accent,
      lineWidth: 1.5,
    });

    // Rule of thirds lines
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1;
    for (const f of [-1 / 6, 1 / 6]) {
      ctx.beginPath();
      ctx.moveTo(fw * f, -fh * 0.5);
      ctx.lineTo(fw * f, fh * 0.5);
      ctx.moveTo(-fw * 0.5, fh * f);
      ctx.lineTo(fw * 0.5, fh * f);
      ctx.stroke();
    }

    // Power point intersection highlight
    const px = fw / 6;
    const py = -fh / 6;
    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }, 12);
    ctx.restore();

    const deg = Math.round((tilt * 180) / Math.PI);
    drawCallout(
      s,
      cx + fw * 0.16,
      cy - fh * 0.16,
      cx + fw * 0.42,
      cy - fh * 0.48,
      `三分焦点 · 倾斜 ${deg}°`,
      `Thirds · Tilt ${deg}°`,
      { highlight: true, align: 'left' }
    );
  } else {
    // Gravitational Lensing: curved spacetime rays bending around massive galaxy cluster toward observer
    const srcX = width * 0.14;
    const lensX = cx;
    const obsX = width * 0.86;
    const bend = lerp(24, 54, wave);

    // Massive gravitational lens core
    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = hexToRgba(theme.accent, 0.22);
      ctx.beginPath();
      ctx.arc(lensX, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }, 14);

    // Upper & lower curved light geodesics
    for (const sign of [-1, 1]) {
      withGlow(ctx, theme, theme.accent, () => {
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(srcX, cy);
        ctx.quadraticCurveTo(lensX, cy + sign * bend * 1.45, obsX, cy);
        ctx.stroke();
      }, 8);

      // Apparent shifted ghost image tangent from observer
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = theme.lineStrong;
      ctx.beginPath();
      ctx.moveTo(obsX, cy);
      ctx.lineTo(srcX + 18, cy + sign * bend * 1.12);
      ctx.stroke();
      ctx.restore();
    }

    // Distant source & Earth observer
    ctx.fillStyle = theme.warn;
    ctx.beginPath();
    ctx.arc(srcX, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawArrow(ctx, obsX + 10, cy, obsX + 2, cy, theme.text1, 1.4, 6);

    drawCallout(s, srcX, cy, srcX + 10, cy + 44, '背景星系', 'Source Galaxy', { align: 'left' });
    drawCallout(
      s,
      lensX,
      cy - 24,
      lensX,
      cy - 58,
      s.hideTitle ? '大质量天体' : '大质量引力透镜',
      s.hideTitle ? 'Massive Body' : 'Gravity Lens',
      {
        highlight: true,
        align: 'center',
      }
    );
    drawCallout(s, obsX, cy, obsX - 8, cy + 44, '地球观测者', 'Observer', { align: 'right' });
  }
};
