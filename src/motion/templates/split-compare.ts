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

type SplitPreset =
  | 'reflow-repaint'
  | 'normal-map'
  | 'pbr'
  | 'ambient-occlusion'
  | 'dynamic-compression'
  | 'dof-bokeh'
  | 'oklch-color';

/**
 * B-class Template: split-compare
 * Crisp before/after comparison with an oscillating luminous vertical divider.
 */
export const splitCompareScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const preset = (params?.preset as SplitPreset) ?? 'reflow-repaint';
  const titleZh = String(params?.titleZh ?? '前后对比');
  const titleEn = String(params?.titleEn ?? 'BEFORE / AFTER');
  const leftZh = String(params?.leftZh ?? '处理前');
  const leftEn = String(params?.leftEn ?? 'BEFORE');
  const rightZh = String(params?.rightZh ?? '处理后');
  const rightEn = String(params?.rightEn ?? 'AFTER');

  drawCornerMeta(s, titleZh, titleEn);

  const padX = 24;
  const padT = 38;
  const padB = 30;
  const areaW = width - padX * 2;
  const areaH = height - padT - padB;
  const wave = pingPongEase(t);
  const splitRatio = lerp(0.28, 0.72, wave);
  const splitX = padX + areaW * splitRatio;

  const drawSide = (side: 'left' | 'right') => {
    ctx.save();
    ctx.beginPath();
    if (side === 'left') {
      ctx.rect(padX, padT, splitX - padX, areaH);
    } else {
      ctx.rect(splitX, padT, padX + areaW - splitX, areaH);
    }
    ctx.clip();

    const cx = padX + areaW * 0.5;
    const cy = padT + areaH * 0.5;

    if (preset === 'reflow-repaint') {
      // Left: Reflow (layout boxes shift & ripple red); Right: Repaint/Composite (only color/transform changes cleanly)
      const shift = side === 'left' ? Math.sin(t * Math.PI * 2) * 14 : 0;
      const boxCount = 4;
      const bw = 42;
      const startX = cx - 96;
      for (let i = 0; i < boxCount; i++) {
        const bx = startX + i * 50 + (i > 0 ? shift : 0);
        const wCur = i === 0 && side === 'left' ? bw + shift : bw;
        drawBox(ctx, bx, cy - 28, Math.max(20, wCur), 56, {
          fill:
            side === 'left'
              ? hexToRgba(theme.danger, i === 0 ? 0.25 : 0.1)
              : hexToRgba(theme.accent, i === 0 ? 0.28 : 0.08),
          stroke: side === 'left' ? theme.danger : theme.accent,
          lineWidth: i === 0 ? 1.6 : 1,
        });
      }
    } else if (preset === 'normal-map') {
      // Left: Flat low-poly plane; Right: Perturbed micro-normal vectors catching angled light
      const r = Math.min(areaW, areaH) * 0.32;
      const lightAngle = t * Math.PI * 2;
      const lx = cx + Math.cos(lightAngle) * r * 1.3;
      const ly = cy - r * 0.7;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = side === 'right' ? theme.accent : theme.lineStrong;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      for (let i = -3; i <= 3; i++) {
        const gx = cx + i * 16;
        const gy = cy + Math.sin(i * 1.4) * 12;
        const nx = side === 'right' ? Math.sin(i * 2.3) * 14 : 0;
        const ny = -22;
        ctx.strokeStyle = side === 'right' ? theme.accent : theme.text3;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + nx, gy + ny);
        ctx.stroke();
      }
      ctx.fillStyle = theme.warn;
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (preset === 'pbr') {
      // Left: Matte Dielectric (roughness 0.85, diffuse); Right: Metallic mirror specular lobe (roughness 0.15)
      const r = Math.min(areaW, areaH) * 0.34;
      const grad = ctx.createRadialGradient(
        cx - r * 0.32,
        cy - r * 0.32,
        side === 'right' ? r * 0.04 : r * 0.2,
        cx,
        cy,
        r
      );
      if (side === 'left') {
        grad.addColorStop(0, hexToRgba(theme.text2, 0.55));
        grad.addColorStop(1, hexToRgba(theme.text3, 0.14));
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.28, theme.accent);
        grad.addColorStop(0.7, hexToRgba(theme.accent, 0.18));
        grad.addColorStop(1, theme.surface);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = side === 'right' ? theme.accent : theme.lineStrong;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (preset === 'ambient-occlusion') {
      // Corner crease contact shadow comparison
      const w = 150;
      const h = 90;
      drawBox(ctx, cx - w * 0.5, cy - h * 0.5, w, h, {
        fill: theme.surface,
        stroke: theme.lineStrong,
      });
      // Nested inner cube casting contact crevice shadow on right
      const iw = 66;
      const ih = 46;
      if (side === 'right') {
        for (let k = 1; k <= 5; k++) {
          ctx.fillStyle = hexToRgba('#000000', 0.12);
          ctx.fillRect(cx - iw * 0.5 - k * 3, cy - ih * 0.5 - k * 3, iw + k * 6, ih + k * 6);
        }
      }
      drawBox(ctx, cx - iw * 0.5, cy - ih * 0.5, iw, ih, {
        fill: side === 'right' ? hexToRgba(theme.accent, 0.22) : hexToRgba(theme.text2, 0.15),
        stroke: side === 'right' ? theme.accent : theme.lineStrong,
        lineWidth: 1.4,
      });
    } else if (preset === 'dynamic-compression') {
      // Audio waveform: Left uncompressed wild peaks; Right soft-clamped above threshold + makeup gain
      const threshold = areaH * 0.22;
      ctx.strokeStyle = hexToRgba(theme.warn, 0.55);
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padX, cy - threshold);
      ctx.lineTo(padX + areaW, cy - threshold);
      ctx.moveTo(padX, cy + threshold);
      ctx.lineTo(padX + areaW, cy + threshold);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = side === 'right' ? theme.accent : theme.text2;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        const sx = padX + u * areaW;
        const raw =
          Math.sin(u * Math.PI * 10 + t * Math.PI * 2) *
          (0.25 + 0.7 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.5)), 2)) *
          (areaH * 0.42);
        const compressed =
          Math.abs(raw) > threshold
            ? Math.sign(raw) * (threshold + (Math.abs(raw) - threshold) * 0.25)
            : raw * 1.2;
        const sy = cy + (side === 'right' ? compressed : raw);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    } else if (preset === 'dof-bokeh') {
      // Left: Deep DoF (f/16, crisp background shapes); Right: Shallow DoF (f/1.4, large circular bokeh discs)
      const bgPts = [
        [cx - 88, cy - 28],
        [cx - 48, cy + 32],
        [cx + 58, cy - 30],
        [cx + 90, cy + 26],
        [cx + 18, cy - 38],
      ];
      for (const [bx, by] of bgPts) {
        ctx.fillStyle = side === 'right' ? hexToRgba(theme.accent, 0.22) : hexToRgba(theme.text2, 0.65);
        ctx.strokeStyle = side === 'right' ? hexToRgba(theme.accent, 0.6) : theme.text2;
        ctx.beginPath();
        ctx.arc(bx, by, side === 'right' ? 16 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Sharp foreground subject always in focus
      drawBox(ctx, cx - 22, cy - 26, 44, 52, {
        fill: theme.surface,
        stroke: theme.accent,
        lineWidth: 1.8,
      });
    } else {
      // OKLCH vs HSL perceptual lightness bands
      const hues = ['#FF6B6B', '#FFB547', '#3DDC97', '#4CC9F0', '#7B8CFF', '#C77DFF'];
      const bw = (areaW - 40) / hues.length;
      hues.forEach((hex, idx) => {
        const bx = padX + 20 + idx * bw;
        // Left (HSL): uneven perceived lightness heights; Right (OKLCH): uniform perceived lightness bar
        const hBar = side === 'right' ? areaH * 0.46 : areaH * (0.28 + ((idx * 37) % 5) * 0.11);
        ctx.fillStyle = hex;
        ctx.fillRect(bx + 4, cy + areaH * 0.25 - hBar, bw - 8, hBar);
      });
    }

    ctx.restore();
  };

  drawSide('left');
  drawSide('right');

  // Outer frame
  drawBox(ctx, padX, padT, areaW, areaH, { stroke: theme.line });

  // Vertical glowing wipe divider
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(splitX, padT - 4);
    ctx.lineTo(splitX, padT + areaH + 4);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(splitX, padT + areaH * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();
  }, 12);

  // Side captions cleanly pinned in bottom corners (anonymized in flashcard hideTitle mode)
  ctx.save();
  ctx.font = fontMono(10, 500);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text2;
  ctx.fillText(
    s.hideTitle ? formatLabel('基准对比 A', 'BASELINE A', labels) : formatLabel(leftZh, leftEn, labels),
    padX,
    padT + areaH + 8
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accent;
  ctx.fillText(
    s.hideTitle ? formatLabel('机制效果 B', 'MECHANISM B', labels) : formatLabel(rightZh, rightEn, labels),
    padX + areaW,
    padT + areaH + 8
  );
  ctx.restore();
};
