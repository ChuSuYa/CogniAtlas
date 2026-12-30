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
 * A-class Hero Scene 04: Transformer Self-Attention
 * Shows 4 sequence tokens projecting Q/K/V, computing scaled dot-product attention matrix,
 * and drawing luminous semantic weight arcs between tokens.
 */
export const selfAttentionScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const tokensZh = ['河岸', '边', '的', '银行'];
  const tokensEn = ['River', 'side', 'of', 'bank'];
  const weights = [
    [0.52, 0.22, 0.08, 0.18],
    [0.34, 0.42, 0.12, 0.12],
    [0.14, 0.18, 0.36, 0.32],
    [0.64, 0.18, 0.06, 0.12], // "bank" attends strongly to "River"
  ];

  // Smoothly sweep active query token across the 4 tokens cyclically (0..3 -> loops cleanly)
  const activeQuery = Math.floor(t * 4) % 4;

  drawCornerMeta(
    s,
    '自注意力机制',
    'SELF-ATTENTION · Q·Kᵀ/√d',
    `Q = ${formatLabel(tokensZh[activeQuery], tokensEn[activeQuery], labels)}`
  );

  const leftPad = 26;
  const tokenAreaW = width * 0.54;
  const tokenY = height * 0.76;
  const tokenXs = [0, 1, 2, 3].map((i) => leftPad + 28 + (i * (tokenAreaW - 56)) / 3);

  // Curved weighted attention arcs above tokens
  for (let target = 0; target < 4; target++) {
    const w = weights[activeQuery][target];
    const x1 = tokenXs[activeQuery];
    const x2 = tokenXs[target];
    const midX = (x1 + x2) * 0.5;
    const span = Math.abs(x2 - x1);
    const arcY = tokenY - 36 - span * 0.58 - (target === activeQuery ? 30 : 0);

    const drawArc = () => {
      ctx.strokeStyle = hexToRgba(theme.accent, 0.18 + w * 0.82);
      ctx.lineWidth = 0.8 + w * 3.0;
      ctx.beginPath();
      if (target === activeQuery) {
        ctx.arc(x1, tokenY - 26, 14, 0.2 * Math.PI, 0.8 * Math.PI, true);
      } else {
        ctx.moveTo(x1, tokenY - 16);
        ctx.quadraticCurveTo(midX, arcY, x2, tokenY - 16);
      }
      ctx.stroke();
    };

    if (w > 0.4) withGlow(ctx, theme, theme.accent, drawArc, 12);
    else drawArc();
  }

  // Token boxes
  tokenXs.forEach((tx, idx) => {
    const isQuery = idx === activeQuery;
    const w = weights[activeQuery][idx];
    const bw = 54;
    const bh = 28;
    const drawTok = () =>
      drawBox(ctx, tx - bw * 0.5, tokenY - bh * 0.5, bw, bh, {
        fill: isQuery ? hexToRgba(theme.accent, 0.26) : hexToRgba(theme.accent, w * 0.22),
        stroke: isQuery ? theme.accent : w > 0.35 ? theme.accent : theme.lineStrong,
        lineWidth: isQuery ? 1.8 : 1,
      });
    if (isQuery) withGlow(ctx, theme, theme.accent, drawTok, 10);
    else drawTok();

    ctx.save();
    ctx.font = fontSans(11, isQuery ? 600 : 500);
    ctx.fillStyle = isQuery ? theme.text1 : theme.text2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatLabel(tokensZh[idx], tokensEn[idx], labels), tx, tokenY);

    // Weight readout underneath each key token
    ctx.font = fontMono(9, 500);
    ctx.fillStyle = w > 0.35 ? theme.accent : theme.text3;
    ctx.fillText(w.toFixed(2), tx, tokenY + 23);
    ctx.restore();
  });

  // Right side: 4x4 Softmax Attention Matrix Heatmap
  const matSize = Math.min(width * 0.32, height * 0.54);
  const matX = width - matSize - 24;
  const matY = height * 0.24;
  const cell = matSize / 4;

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = weights[r][c];
      const isRowActive = r === activeQuery;
      const cx = matX + c * cell;
      const cy = matY + r * cell;
      ctx.fillStyle = hexToRgba(theme.accent, isRowActive ? val * 0.85 : val * 0.24);
      ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
      ctx.strokeStyle = isRowActive ? hexToRgba(theme.accent, 0.7) : theme.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 1, cy + 1, cell - 2, cell - 2);
    }
  }

  // Highlight active row frame
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(matX, matY + activeQuery * cell, matSize, cell);
  }, 8);

  ctx.save();
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'center';
  ctx.fillText(formatLabel('注意力权重矩阵', 'SOFTMAX MATRIX', labels), matX + matSize * 0.5, matY + matSize + 14);
  ctx.restore();
};
