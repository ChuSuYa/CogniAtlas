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
 * A-class Hero Scene 12: Central Limit Order Book (CLOB) Matching Engine
 * Displays Ask depth (red/coral, descending) and Bid depth (green/accent, ascending)
 * as an incoming aggressive buy market order sweeps the best ask level and shifts mid-price.
 */
export const orderBookScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const sweep = pingPongEase(t); // 0 = resting spread, 1 = best ask consumed & price lifted
  const midPrice = (100.2 + sweep * 0.15).toFixed(2);
  drawCornerMeta(
    s,
    '限价订单簿撮合',
    'ORDER BOOK MATCHING',
    formatLabel(`中间价 ${midPrice}`, `MID $${midPrice}`, labels)
  );

  const padX = 24;
  const topY = 38;
  const bookW = Math.min(width * 0.62, 310);
  const bookX = padX;
  const rowH = Math.max(16, (height - topY - 40) / 8);

  const asks = [
    { price: '100.50', qty: 0.78 },
    { price: '100.40', qty: 0.54 },
    { price: '100.30', qty: Math.max(0.08, 0.48 - Math.max(0, sweep - 0.55) * 0.85) },
    { price: '100.25', qty: Math.max(0.0, 0.62 * (1 - Math.min(1, sweep * 1.45))) },
  ];
  const bids = [
    { price: '100.15', qty: 0.58 + sweep * 0.18 },
    { price: '100.10', qty: 0.72 },
    { price: '100.00', qty: 0.86 },
  ];

  const askCol = '#FF6B6B';
  const bidCol = '#3DDC97';

  // Asks (top half)
  asks.forEach((row, idx) => {
    const y = topY + idx * rowH;
    const barW = row.qty * (bookW - 76);
    const isSweeping = idx === 3 && sweep > 0.1 && sweep < 0.72;
    ctx.fillStyle = hexToRgba(askCol, isSweeping ? 0.38 : 0.18);
    ctx.fillRect(bookX + 68, y + 2, barW, rowH - 4);
    if (isSweeping) {
      ctx.strokeStyle = askCol;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bookX + 68, y + 2, Math.max(2, barW), rowH - 4);
    }
    ctx.font = fontMono(10, isSweeping ? 600 : 500);
    ctx.fillStyle = askCol;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.price, bookX + 4, y + rowH * 0.5);
  });

  // Spread line
  const spreadY = topY + 4 * rowH + rowH * 0.45;
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(bookX, spreadY);
  ctx.lineTo(bookX + bookW, spreadY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = fontMono(9, 600);
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'right';
  ctx.fillText(
    formatLabel(`价差 ${(0.1 + sweep * 0.05).toFixed(2)}`, `SPREAD ${(0.1 + sweep * 0.05).toFixed(2)}`, labels),
    bookX + bookW,
    spreadY - 4
  );
  ctx.restore();

  // Bids (bottom half)
  bids.forEach((row, idx) => {
    const y = topY + (idx + 5) * rowH;
    const barW = row.qty * (bookW - 76);
    ctx.fillStyle = hexToRgba(bidCol, 0.18);
    ctx.fillRect(bookX + 68, y + 2, barW, rowH - 4);
    ctx.font = fontMono(10, 500);
    ctx.fillStyle = bidCol;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.price, bookX + 4, y + rowH * 0.5);
  });

  // Right side: Incoming Market Buy Order flying in to hit Best Ask
  const rightX = bookX + bookW + 18;
  const rightW = Math.max(76, width - rightX - 18);
  const ticketY = lerp(topY + 5.2 * rowH, topY + 3.2 * rowH, sweep);

  withGlow(ctx, theme, theme.accent, () => {
    drawBox(ctx, rightX, ticketY - 18, rightW, 38, {
      fill: theme.accentSoft,
      stroke: theme.accent,
      lineWidth: 1.5,
    });
  }, 10);

  ctx.save();
  ctx.font = fontMono(9, 600);
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatLabel('市价买单', 'MKT BUY', labels), rightX + rightW * 0.5, ticketY - 4);
  ctx.font = fontMono(9, 400);
  ctx.fillStyle = theme.text2;
  ctx.fillText(
    sweep > 0.5
      ? formatLabel('成交 100.25', 'FILLED @100.25', labels)
      : formatLabel('数量 120', 'QTY 120', labels),
    rightX + rightW * 0.5,
    ticketY + 9
  );
  ctx.restore();
};
