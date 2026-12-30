import {
  drawBackdrop,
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

/**
 * A-class Hero Scene 08: Skeletal Rigging & Skinning Weights
 * 2-bone articulated limb bending smoothly while skin mesh vertices deform via blended bone weights
 * displayed as a clean red->amber->cyan weight gradient around the elbow joint.
 */
export const riggingWeightsScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const bend = pingPongEase(t); // 0 = straight, 1 = bent 78 deg
  const angleDeg = Math.round(bend * 78);
  drawCornerMeta(
    s,
    '骨骼绑定与蒙皮权重',
    'RIGGING & WEIGHTS',
    formatLabel(`关节 ${angleDeg}°`, `JOINT ${angleDeg}°`, labels)
  );

  const rootX = width * 0.24;
  const rootY = height * 0.62;
  const boneLen1 = Math.min(width * 0.24, 115);
  const boneLen2 = Math.min(width * 0.24, 110);

  const a1 = -0.18;
  const a2 = a1 - bend * 1.36; // forearm bends upward cleanly

  const jointX = rootX + Math.cos(a1) * boneLen1;
  const jointY = rootY + Math.sin(a1) * boneLen1;
  const tipX = jointX + Math.cos(a2) * boneLen2;
  const tipY = jointY + Math.sin(a2) * boneLen2;

  // Build smooth deformed mesh sleeve around the 2 bones using Linear Blend Skinning (LBS)
  const samples = 14;
  const halfThick = 19;
  const topVerts: Array<{ x: number; y: number; w2: number }> = [];
  const botVerts: Array<{ x: number; y: number; w2: number }> = [];

  for (let i = 0; i <= samples; i++) {
    const u = i / samples; // 0..1 along total rest arm length
    const restX = u * (boneLen1 + boneLen2);

    // Smooth weight transition across joint region u in [0.35, 0.65]
    const w2 = Math.max(0, Math.min(1, (u - 0.34) / 0.32));
    const smoothW2 = w2 * w2 * (3 - 2 * w2);
    const w1 = 1 - smoothW2;

    const transform = (lx: number, ly: number): [number, number] => {
      // Transform by Bone 1 (pivoted at root)
      const b1x = rootX + lx * Math.cos(a1) - ly * Math.sin(a1);
      const b1y = rootY + lx * Math.sin(a1) + ly * Math.cos(a1);
      // Transform by Bone 2 (pivoted at joint, local offset from boneLen1)
      const rx2 = lx - boneLen1;
      const b2x = jointX + rx2 * Math.cos(a2) - ly * Math.sin(a2);
      const b2y = jointY + rx2 * Math.sin(a2) + ly * Math.cos(a2);
      return [b1x * w1 + b2x * smoothW2, b1y * w1 + b2y * smoothW2];
    };

    const [tx, ty] = transform(restX, -halfThick);
    const [bx, by] = transform(restX, halfThick);
    topVerts.push({ x: tx, y: ty, w2: smoothW2 });
    botVerts.push({ x: bx, y: by, w2: smoothW2 });
  }

  ctx.save();
  // Fill translucent skin silhouette
  ctx.fillStyle = hexToRgba(theme.accent, 0.08);
  ctx.beginPath();
  topVerts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  for (let i = botVerts.length - 1; i >= 0; i--) {
    ctx.lineTo(botVerts[i].x, botVerts[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Draw skin mesh cross-ribs & boundary colored by joint weight (red=100% Bone2, accent=blend, gray=Bone1)
  for (let i = 0; i <= samples; i++) {
    const tv = topVerts[i];
    const bv = botVerts[i];
    const w = tv.w2;
    const isBlend = w > 0.08 && w < 0.92;
    const col = isBlend ? theme.warn : w >= 0.92 ? theme.accent : theme.lineStrong;

    ctx.strokeStyle = hexToRgba(col, isBlend ? 0.85 : 0.45);
    ctx.lineWidth = isBlend ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(tv.x, tv.y);
    ctx.lineTo(bv.x, bv.y);
    ctx.stroke();

    // Vertex dots
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(tv.x, tv.y, isBlend ? 2.8 : 2, 0, Math.PI * 2);
    ctx.arc(bv.x, bv.y, isBlend ? 2.8 : 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer mesh edge outline
  ctx.strokeStyle = theme.text2;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  topVerts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  ctx.stroke();
  ctx.beginPath();
  botVerts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  ctx.stroke();

  // Draw diamond Bone prisms inside the mesh
  const drawBone = (x1: number, y1: number, x2: number, y2: number, col: string) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 7;
    const ny = (dx / len) * 7;
    const mx = lerp(x1, x2, 0.22);
    const my = lerp(y1, y2, 0.22);
    withGlow(ctx, theme, col, () => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx + nx, my + ny);
      ctx.lineTo(x2, y2);
      ctx.lineTo(mx - nx, my - ny);
      ctx.closePath();
      ctx.stroke();
    }, 10);
  };

  drawBone(rootX, rootY, jointX, jointY, theme.text1);
  drawBone(jointX, jointY, tipX, tipY, theme.accent);

  // Joint pivot rings
  for (const [jx, jy, col] of [
    [rootX, rootY, theme.text1],
    [jointX, jointY, theme.warn],
    [tipX, tipY, theme.accent],
  ] as Array<[number, number, string]>) {
    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(jx, jy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Weight legend bottom-right
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.warn;
  ctx.textAlign = 'right';
  ctx.fillText(formatLabel('过渡权重 W1+W2=1.0', 'BLENDED WEIGHTS', labels), width - 20, height - 16);
  ctx.restore();

  drawCallout(s, jointX, jointY, jointX + 18, jointY + 38, '平滑蒙皮关节', 'Smooth Joint Blend', {
    highlight: true,
    align: 'left',
  });
};
