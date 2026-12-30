import {
  drawArrow,
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  fontMono,
  formatLabel,
  hexToRgba,
  loopT,
  pingPongEase,
  withGlow,
  type Scene,
} from '../kit';

/**
 * A-class Hero Scene 02: UV Unwrapping
 * Left: 3D isometric wireframe cube with glowing seam cuts.
 * Right: 2D UV coordinate space [0,1]x[0,1] unfolding the 6 cube faces into a flat texture net.
 */
export const uvUnwrapScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const unfold = pingPongEase(t); // 0 = folded, 1 = fully unwrapped UV net
  drawCornerMeta(
    s,
    '平面纹理接缝展开',
    'UV UNWRAPPING',
    formatLabel(`展开 ${Math.round(unfold * 100)}%`, `UNFOLD ${Math.round(unfold * 100)}%`, labels)
  );

  // Left: Isometric 3D Cube rotating gently
  const leftCx = width * 0.27;
  const cy = height * 0.54;
  const size = Math.min(width * 0.14, height * 0.21);
  const yaw = t * Math.PI * 2;
  const pitch = 0.55;

  const verts: Array<[number, number, number]> = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ];

  const proj = verts.map(([x, y, z]) => {
    const rx = x * Math.cos(yaw) - z * Math.sin(yaw);
    const rz = x * Math.sin(yaw) + z * Math.cos(yaw);
    const ry = y * Math.cos(pitch) - rz * Math.sin(pitch);
    return [leftCx + rx * size, cy + ry * size] as [number, number];
  });

  const edges: Array<[number, number, boolean]> = [
    [0, 1, true],
    [1, 2, false],
    [2, 3, true],
    [3, 0, false],
    [4, 5, false],
    [5, 6, true],
    [6, 7, false],
    [7, 4, true],
    [0, 4, true],
    [1, 5, false],
    [2, 6, false],
    [3, 7, true],
  ];

  ctx.save();
  for (const [a, b, isSeam] of edges) {
    const drawEdge = () => {
      ctx.strokeStyle = isSeam ? theme.warn : theme.accent;
      ctx.lineWidth = isSeam ? 1.8 : 1.1;
      if (isSeam && unfold > 0.2) ctx.setLineDash([4, 2]);
      else ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(proj[a][0], proj[a][1]);
      ctx.lineTo(proj[b][0], proj[b][1]);
      ctx.stroke();
    };
    if (isSeam) withGlow(ctx, theme, theme.warn, drawEdge, 8);
    else drawEdge();
  }
  ctx.setLineDash([]);
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.fillText(formatLabel('3D 网格 + 接缝 (Seam)', '3D MESH + SEAMS', labels), leftCx, height - 18);
  ctx.restore();

  // Transition arrow
  drawArrow(ctx, width * 0.42, cy, width * 0.5, cy, theme.accent, 1.5, 7);

  // Right: 2D UV Unit Square [0..1] x [0..1]
  const uvSize = Math.min(width * 0.36, height * 0.62);
  const uvX = width * 0.54;
  const uvY = cy - uvSize * 0.5;

  drawBox(ctx, uvX, uvY, uvSize, uvSize, {
    fill: theme.surface,
    stroke: theme.lineStrong,
    lineWidth: 1,
  });

  // UV Axes Labels
  ctx.save();
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'left';
  ctx.fillText('U →', uvX + uvSize - 20, uvY + uvSize + 13);
  ctx.fillText('↑ V', uvX - 24, uvY + 10);

  // 6 Cube faces unfolding from central face (col=1, row=1) into flat UV cross
  const cell = uvSize / 4.4;
  const centerFaceX = uvX + uvSize * 0.42;
  const centerFaceY = uvY + uvSize * 0.5;
  const faces = [
    { gx: 0, gy: 0, tag: 'F' },
    { gx: -1, gy: 0, tag: 'L' },
    { gx: 1, gy: 0, tag: 'R' },
    { gx: 2, gy: 0, tag: 'B' },
    { gx: 0, gy: -1, tag: 'T' },
    { gx: 0, gy: 1, tag: 'D' },
  ];

  faces.forEach((f, idx) => {
    const fx = centerFaceX + f.gx * cell * unfold - cell * 0.5;
    const fy = centerFaceY + f.gy * cell * unfold - cell * 0.5;
    const isCenter = idx === 0;
    const drawFace = () => {
      drawBox(ctx, fx, fy, cell, cell, {
        fill: isCenter ? hexToRgba(theme.accent, 0.25) : theme.accentSoft,
        stroke: theme.accent,
        lineWidth: isCenter ? 1.5 : 1,
      });
      // Internal 2x2 UV checker inside each face
      ctx.fillStyle = hexToRgba(theme.accent, 0.22);
      ctx.fillRect(fx, fy, cell * 0.5, cell * 0.5);
      ctx.fillRect(fx + cell * 0.5, fy + cell * 0.5, cell * 0.5, cell * 0.5);
    };
    if (isCenter) withGlow(ctx, theme, theme.accent, drawFace, 10);
    else drawFace();

    if (unfold > 0.35 || isCenter) {
      ctx.font = fontMono(9, 600);
      ctx.fillStyle = theme.text1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.tag, fx + cell * 0.5, fy + cell * 0.5);
    }
  });

  // Origin coordinate caption
  ctx.font = fontMono(9, 400);
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'left';
  ctx.fillText(formatLabel('2D UV 纹理空间 (0,0)-(1,1)', 'UV SPACE [0,1]', labels), uvX, height - 18);
  ctx.restore();
};
