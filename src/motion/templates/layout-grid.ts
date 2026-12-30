import {
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  fontMono,
  fontSans,
  formatLabel,
  hexToRgba,
  lerp,
  loopT,
  pingPongEase,
  withGlow,
  type Scene,
} from '../kit';

type LayoutPreset = 'flexbox-grid' | 'kerning-leading' | 'gestalt';

/**
 * B-class Template: layout-grid
 * Precision visual layout comparisons: 1D Flexbox vs 2D Grid, optical kerning/leading guides,
 * and Gestalt proximity & closure grouping.
 */
export const layoutGridScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const preset = (params?.preset as LayoutPreset) ?? 'flexbox-grid';
  const titleZh = String(params?.titleZh ?? '布局网格');
  const titleEn = String(params?.titleEn ?? 'LAYOUT GRID');
  drawCornerMeta(s, titleZh, titleEn);

  const wave = pingPongEase(t);

  if (preset === 'flexbox-grid') {
    // Left half: 1D Flexbox main-axis justify shifting; Right half: 2D CSS Grid tracks with spanning item
    const padX = 22;
    const mid = width * 0.5;
    const boxY = 44;
    const boxH = height - 74;
    const halfW = mid - padX - 10;

    // Left: Flexbox
    drawBox(ctx, padX, boxY, halfW, boxH, { fill: theme.surface, stroke: theme.line });
    const flexGap = lerp(4, 18, wave);
    const itemW = Math.min(34, (halfW - 24 - flexGap * 2) / 3);
    const totalW = itemW * 3 + flexGap * 2;
    const startX = padX + (halfW - totalW) * 0.5;
    for (let i = 0; i < 3; i++) {
      const ix = startX + i * (itemW + flexGap);
      drawBox(ctx, ix, boxY + boxH * 0.35, itemW, boxH * 0.3, {
        fill: theme.accentSoft,
        stroke: theme.accent,
        lineWidth: 1.4,
      });
    }
    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.text2;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel('Flexbox 一维主轴', '1D FLEX AXIS', labels), padX + halfW * 0.5, boxY + boxH + 14);

    // Right: CSS Grid
    const rx = mid + 10;
    drawBox(ctx, rx, boxY, halfW, boxH, { fill: theme.surface, stroke: theme.line });
    const cols = 3;
    const rows = 2;
    const cellW = (halfW - 24) / cols;
    const cellH = (boxH - 24) / rows;
    const gx = rx + 12;
    const gy = boxY + 12;
    const spanW = lerp(cellW - 4, cellW * 2 - 4, wave);

    withGlow(ctx, theme, theme.accent, () => {
      drawBox(ctx, gx, gy, spanW, cellH - 4, {
        fill: hexToRgba(theme.accent, 0.25),
        stroke: theme.accent,
        lineWidth: 1.5,
      });
    }, 8);
    drawBox(ctx, gx + cellW * 2, gy, cellW - 4, cellH * 2 - 4, {
      fill: theme.accentSoft,
      stroke: theme.lineStrong,
    });
    drawBox(ctx, gx, gy + cellH, cellW * 2 - 4, cellH - 4, {
      fill: hexToRgba(theme.text2, 0.08),
      stroke: theme.lineStrong,
    });
    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel('Grid 二维行列轨道', '2D GRID TRACKS', labels), rx + halfW * 0.5, boxY + boxH + 14);
  } else if (preset === 'kerning-leading') {
    // Optical kerning between "A" & "V" + baseline leading guides
    const cx = width * 0.5;
    const topY = height * 0.44;
    const leading = lerp(24, 44, wave);
    const kernPull = lerp(0, -14, wave);

    ctx.save();
    // Baseline & cap-height guides
    ctx.strokeStyle = theme.line;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(width * 0.16, topY);
    ctx.lineTo(width * 0.84, topY);
    ctx.moveTo(width * 0.16, topY + leading);
    ctx.lineTo(width * 0.84, topY + leading);
    ctx.stroke();
    ctx.setLineDash([]);

    // Kerning band highlight between A and V
    const aX = cx - 42;
    const vX = cx + 10 + kernPull;
    ctx.fillStyle = hexToRgba(theme.accent, 0.18);
    ctx.fillRect(aX + 18, topY - 40, Math.max(4, vX - aX - 18), 40);

    // Clean unified Google Translate standard sans glyphs A V A
    ctx.font = fontSans(46, 500);
    ctx.fillStyle = theme.text1;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText('A', aX, topY);
    ctx.fillText('V', vX, topY);
    ctx.fillText('A', vX + 42 + kernPull * 0.6, topY);

    // Second line showing leading breathability
    ctx.font = fontSans(13, 400);
    ctx.fillStyle = theme.text2;
    ctx.textAlign = 'center';
    ctx.fillText(
      formatLabel('视觉字距与行高决定阅读呼吸感', 'Optical spacing shapes reading rhythm', labels),
      cx,
      topY + leading
    );

    // Leading caliper line on right
    const calX = width * 0.84;
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(calX, topY);
      ctx.lineTo(calX, topY + leading);
      ctx.stroke();
    }, 8);
    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'right';
    ctx.fillText(
      formatLabel(`行距 ${Math.round(leading)}px`, `LEADING ${Math.round(leading)}px`, labels),
      calX - 6,
      topY + leading * 0.5 + 3
    );
    ctx.restore();
  } else {
    // Gestalt Proximity & Similarity: uniform grid of 18 dots clustering into 3 distinct perceptual groups
    const cx = width * 0.5;
    const cy = height * 0.54;
    const groupShift = lerp(0, 26, wave);

    ctx.save();
    for (let g = -1; g <= 1; g++) {
      const gx = cx + g * (52 + groupShift);
      if (wave > 0.45) {
        drawBox(ctx, gx - 24, cy - 38, 48, 76, {
          fill: hexToRgba(theme.accent, (wave - 0.45) * 0.16),
          stroke: hexToRgba(theme.accent, (wave - 0.45) * 0.85),
          dashed: [3, 3],
        });
      }
      for (let r = -1; r <= 1; r++) {
        for (let c = 0; c < 2; c++) {
          const dx = gx + (c === 0 ? -9 : 9);
          const dy = cy + r * 22;
          const isAccentGroup = g === 0;
          ctx.fillStyle = isAccentGroup ? theme.accent : theme.text2;
          ctx.beginPath();
          ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.font = fontMono(10, 500);
    ctx.fillStyle = wave > 0.5 ? theme.accent : theme.text3;
    ctx.textAlign = 'center';
    ctx.fillText(
      formatLabel(
        wave > 0.5 ? '接近性 + 相似性 → 自动感知为 3 组' : '均匀点阵 → 尚未分组',
        wave > 0.5 ? 'PROXIMITY -> 3 GROUPS' : 'UNIFORM FIELD',
        labels
      ),
      cx,
      height - 18
    );
    ctx.restore();
  }
};
