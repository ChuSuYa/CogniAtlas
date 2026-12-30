import {
  drawArrow,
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
 * A-class Hero Scene 15: Virtual DOM Reconciliation & Keyed Diff
 * Left: Old Virtual DOM tree; Center: New Virtual DOM tree showing keyed reuse vs modified node;
 * Bottom: Minimal surgical Patch operation committed to Real DOM.
 */
export const vdomDiffScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const stage = t < 0.34 ? 0 : t < 0.68 ? 1 : 2;
  const stZh = ['1. 生成新虚拟树', '2. 同层 Key 差异比对', '3. 最小化 Patch 更新真实 DOM'];
  const stEn = ['1. BUILD NEXT VDOM', '2. KEYED TREE DIFF', '3. MINIMAL DOM PATCH'];
  drawCornerMeta(s, '虚拟 DOM 差异比对', 'VDOM RECONCILIATION', formatLabel(stZh[stage], stEn[stage], labels));

  const drawTree = (
    cx: number,
    topY: number,
    titleZh: string,
    titleEn: string,
    nodes: Array<{ id: string; xOff: number; yOff: number; state: 'same' | 'dirty' | 'new' }>
  ) => {
    const rootX = cx;
    const rootY = topY + 18;
    // Edges from root to children
    for (let i = 1; i < nodes.length; i++) {
      ctx.strokeStyle = theme.lineStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rootX, rootY + 10);
      ctx.lineTo(cx + nodes[i].xOff, topY + nodes[i].yOff - 10);
      ctx.stroke();
    }

    for (const n of nodes) {
      const nx = cx + n.xOff;
      const ny = topY + n.yOff;
      const col =
        n.state === 'dirty' && stage >= 1
          ? theme.warn
          : n.state === 'new' && stage >= 1
            ? theme.accent
            : theme.lineStrong;
      const drawNode = () =>
        drawBox(ctx, nx - 20, ny - 10, 40, 20, {
          fill:
            n.state !== 'same' && stage >= 1
              ? hexToRgba(col, 0.2)
              : theme.surface,
          stroke: col,
          lineWidth: n.state !== 'same' && stage >= 1 ? 1.6 : 1,
        });
      if (n.state !== 'same' && stage >= 1) withGlow(ctx, theme, col, drawNode, 8);
      else drawNode();

      ctx.font = fontMono(9, 600);
      ctx.fillStyle = n.state !== 'same' && stage >= 1 ? col : theme.text2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.id, nx, ny);
    }

    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.text3;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel(titleZh, titleEn, labels), cx, topY - 4);
  };

  const treeY = 54;
  const oldCx = width * 0.26;
  const newCx = width * 0.74;

  drawTree(oldCx, treeY, '旧 VDOM 树', 'PREV VDOM', [
    { id: '<ul>', xOff: 0, yOff: 18, state: 'same' },
    { id: 'A', xOff: -46, yOff: 64, state: 'same' },
    { id: 'B', xOff: 0, yOff: 64, state: 'dirty' },
    { id: 'C', xOff: 46, yOff: 64, state: 'same' },
  ]);

  drawTree(newCx, treeY, '新 VDOM 树', 'NEXT VDOM', [
    { id: '<ul>', xOff: 0, yOff: 18, state: 'same' },
    { id: 'A', xOff: -46, yOff: 64, state: 'same' },
    { id: "B'", xOff: 0, yOff: 64, state: 'dirty' },
    { id: 'D', xOff: 46, yOff: 64, state: 'new' },
  ]);

  // Center diff comparison badge
  drawArrow(ctx, oldCx + 76, treeY + 46, newCx - 76, treeY + 46, stage >= 1 ? theme.accent : theme.line, 1.5, 7);
  ctx.font = fontMono(9, 600);
  ctx.fillStyle = stage >= 1 ? theme.accent : theme.text3;
  ctx.textAlign = 'center';
  ctx.fillText(formatLabel('线性差异比对', 'DIFF O(n)', labels), width * 0.5, treeY + 34);

  // Bottom Real DOM Patch Strip
  const domY = height - 56;
  const domW = Math.min(width * 0.74, 340);
  const domX = width * 0.5 - domW * 0.5;
  const patched = stage === 2;

  const drawDomBar = () =>
    drawBox(ctx, domX, domY, domW, 34, {
      fill: patched ? theme.accentSoft : theme.surface,
      stroke: patched ? theme.accent : theme.lineStrong,
      lineWidth: patched ? 1.6 : 1,
    });
  if (patched) withGlow(ctx, theme, theme.accent, drawDomBar, 10);
  else drawDomBar();

  ctx.font = fontMono(10, 500);
  ctx.fillStyle = patched ? theme.text1 : theme.text2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    patched
      ? formatLabel("Real DOM: 仅更新 B' 与替换 D（A 零重建）", "PATCH: UPDATE B' + REPLACE D (REUSE A)", labels)
      : formatLabel('Real DOM: 等待提交最小补丁', 'REAL DOM: WAITING FOR PATCH', labels),
    width * 0.5,
    domY + 17
  );
};
