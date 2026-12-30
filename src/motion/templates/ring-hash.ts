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

export interface RingCycleNodeDef {
  labelZh: string;
  labelEn: string;
}

/**
 * B-class Template: ring-hash
 * Supports consistent hashing ring (default) AND custom cyclic state machines
 * (e.g. Cardiac Cycle, Cell Cycle G1-S-G2-M, Chemical Equilibrium, Core Game Loop).
 */
export const ringHashScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const titleZh = String(params?.titleZh ?? '一致性哈希环');
  const titleEn = String(params?.titleEn ?? 'CONSISTENT HASH RING');
  const customNodes = params?.cycleNodes as RingCycleNodeDef[] | undefined;

  if (customNodes && customNodes.length >= 3) {
    const rightMetaZh = String(params?.metaZh ?? '周期循环');
    const rightMetaEn = String(params?.metaEn ?? 'CYCLE');
    drawCornerMeta(s, titleZh, titleEn, formatLabel(rightMetaZh, rightMetaEn, labels));

    const cx = width * 0.5;
    const cy = height * 0.54;
    const r = Math.min(width, height) * 0.3;
    const n = customNodes.length;
    const activeIdx = Math.min(n - 1, Math.floor(t * n));
    const headAngle = -Math.PI * 0.5 + t * Math.PI * 2;

    ctx.save();
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Active illuminated sweep arc
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, headAngle - (Math.PI * 2) / n * 0.72, headAngle, false);
      ctx.stroke();

      const hx = cx + Math.cos(headAngle) * r;
      const hy = cy + Math.sin(headAngle) * r;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }, 12);

    customNodes.forEach((node, idx) => {
      const a = -Math.PI * 0.5 + (idx / n) * Math.PI * 2;
      const nx = cx + Math.cos(a) * r;
      const ny = cy + Math.sin(a) * r;
      const isAct = idx === activeIdx;

      const drawDot = () => {
        ctx.fillStyle = isAct ? theme.accent : theme.surface;
        ctx.strokeStyle = isAct ? theme.accent : theme.lineStrong;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(nx, ny, isAct ? 8.5 : 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };
      if (isAct) withGlow(ctx, theme, theme.accent, drawDot, 12);
      else drawDot();

      const lx = cx + Math.cos(a) * (r + 28);
      const ly = cy + Math.sin(a) * (r + 22);
      ctx.font = fontMono(9.5, isAct ? 600 : 500);
      ctx.fillStyle = isAct ? theme.accent : theme.text2;
      ctx.textAlign = Math.cos(a) > 0.25 ? 'left' : Math.cos(a) < -0.25 ? 'right' : 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatLabel(node.labelZh, node.labelEn, labels), lx, ly);
    });

    const centerZh = String(params?.centerZh ?? customNodes[activeIdx].labelZh);
    const centerEn = String(params?.centerEn ?? customNodes[activeIdx].labelEn);
    ctx.font = fontMono(10, 600);
    ctx.fillStyle = theme.text1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      s.hideTitle ? formatLabel(`阶段 ${activeIdx + 1}/${n}`, `PHASE ${activeIdx + 1}/${n}`, labels) : formatLabel(centerZh, centerEn, labels),
      cx,
      cy
    );
    ctx.restore();
    return;
  }

  drawCornerMeta(s, titleZh, titleEn, '0 .. 2^32-1');

  const cx = width * 0.5;
  const cy = height * 0.55;
  const r = Math.min(width, height) * 0.31;

  // Base hash ring
  ctx.save();
  ctx.strokeStyle = theme.lineStrong;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const nodeAngles = [0.2, 2.1, 4.1]; // 3 permanent nodes
  const extraNodeActive = t >= 0.38 && t <= 0.84;
  const extraAngle = 1.15;

  // Draw clockwise ownership arc for active key at angle 0.65
  const keyAngle = 0.65;
  const targetAngle = extraNodeActive ? extraAngle : nodeAngles[1];

  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, keyAngle, targetAngle, false);
    ctx.stroke();
  }, 12);

  // Permanent nodes
  nodeAngles.forEach((a, idx) => {
    const nx = cx + Math.cos(a) * r;
    const ny = cy + Math.sin(a) * r;
    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = theme.text1;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = fontMono(9, 600);
    ctx.fillStyle = theme.text2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`N${idx + 1}`, nx, ny);
  });

  // Dynamic joining node N4
  const ex = cx + Math.cos(extraAngle) * r;
  const ey = cy + Math.sin(extraAngle) * r;
  if (extraNodeActive) {
    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(ex, ey, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }, 12);
    ctx.font = fontMono(9, 700);
    ctx.fillStyle = theme.bg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N4', ex, ey);
  } else {
    ctx.strokeStyle = theme.line;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Key dot
  const kx = cx + Math.cos(keyAngle) * r;
  const ky = cy + Math.sin(keyAngle) * r;
  ctx.fillStyle = theme.warn;
  ctx.beginPath();
  ctx.arc(kx, ky, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Other unaffected keys
  for (const ka of [2.6, 3.3, 4.8, 5.5]) {
    ctx.fillStyle = hexToRgba(theme.text2, 0.55);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ka) * r, cy + Math.sin(ka) * r, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawCallout(s, kx, ky, kx + 28, ky - 22, '键 Key (顺时针寻址)', 'Key -> Clockwise', {
    highlight: true,
    align: 'left',
  });
  drawCallout(
    s,
    ex,
    ey,
    ex + 32,
    ey + 20,
    extraNodeActive ? '扩容仅迁移相邻段' : '其余节点零迁移',
    extraNodeActive ? 'Minimal Remap' : 'Stable Ring',
    { highlight: extraNodeActive, align: 'left' }
  );
};
