import {
  clamp,
  drawBackdrop,
  drawCallout,
  drawCornerMeta,
  easeInOut,
  fontMono,
  fontSans,
  formatLabel,
  hexToRgba,
  lerp,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

type CurvePreset =
  | 'compound'
  | 'yield-inversion'
  | 'gradient-descent'
  | 'dunning-kruger'
  | 'forgetting-curve'
  | 'flow-channel'
  | 'anchoring'
  | 'easing-spring'
  | 'amm-xyk'
  | 'custom';

function evalPiecewise(points: Array<[number, number]>, u: number): number {
  if (points.length === 0) return 0.5;
  if (u <= points[0][0]) return points[0][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    if (u <= x1) {
      const f = (u - x0) / Math.max(1e-5, x1 - x0);
      return lerp(y0, y1, f);
    }
  }
  return points[points.length - 1][1];
}

function evalCurvePreset(kind: CurvePreset, x: number, phaseProgress: number): number {
  const u = clamp(x, 0, 1);
  switch (kind) {
    case 'compound':
      return clamp((Math.pow(1.09, u * 26) - 1) / (Math.pow(1.09, 26) - 1), 0, 1);
    case 'yield-inversion': {
      // Smoothly morphs from normal upward-sloping curve to inverted downward-sloping curve & back
      const inv = 0.5 - 0.5 * Math.cos(phaseProgress * Math.PI * 2);
      const normal = 0.25 + 0.55 * Math.pow(u, 0.55);
      const inverted = 0.82 - 0.52 * Math.pow(u, 0.72) + 0.08 * Math.sin(u * Math.PI);
      return clamp(lerp(normal, inverted, inv), 0.08, 0.94);
    }
    case 'gradient-descent': {
      // Convex valley with a shallow local dip
      return clamp(0.15 + 1.95 * Math.pow(u - 0.62, 2) + 0.06 * Math.sin(u * 12), 0.1, 0.92);
    }
    case 'dunning-kruger': {
      // Peak of Mount Stupid -> Valley of Despair -> Slope of Enlightenment -> Plateau
      const peak = 0.78 * Math.exp(-Math.pow((u - 0.16) / 0.09, 2));
      const valley = -0.35 * Math.exp(-Math.pow((u - 0.38) / 0.12, 2));
      const slope = 0.18 + 0.56 * Math.pow(u, 0.85);
      return clamp(peak + valley + slope * 0.85, 0.1, 0.94);
    }
    case 'forgetting-curve': {
      // Exponential decay with spaced repetition boosts at 0.24, 0.54, 0.8
      const segs = [0, 0.24, 0.54, 0.8];
      let lastBoost = 0;
      let stability = 0.12;
      for (let i = 0; i < segs.length; i++) {
        if (u >= segs[i]) {
          lastBoost = segs[i];
          stability = 0.12 * Math.pow(2.15, i);
        }
      }
      return clamp(0.18 + 0.76 * Math.exp(-(u - lastBoost) / stability), 0.14, 0.95);
    }
    case 'flow-channel':
      return clamp(0.15 + u * 0.72, 0.05, 0.95);
    case 'anchoring': {
      // Two anchoring pulls converging toward different estimates
      return clamp(0.5 + 0.34 * Math.sin((u - 0.5) * Math.PI), 0.1, 0.9);
    }
    case 'easing-spring': {
      // Damped harmonic spring overshoot curve
      const omega = 13.0;
      const zeta = 0.36;
      const tau = u * 1.4;
      const val = 1 - Math.exp(-zeta * omega * tau) * Math.cos(omega * Math.sqrt(1 - zeta * zeta) * tau);
      return clamp(0.15 + val * 0.66, 0.08, 0.96);
    }
    case 'amm-xyk': {
      // Constant product hyperbola x * y = k
      const vx = 0.16 + u * 0.82;
      return clamp(0.12 / vx, 0.1, 0.94);
    }
    case 'custom':
      return clamp(0.2 + 0.6 * u, 0.05, 0.95);
  }
}

/**
 * B-class Template: curve-plot
 * Dynamic scientific/editorial plot with axes, reference baseline, animated curve/marker, and callouts.
 */
export const curvePlotScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const preset = (params?.preset as CurvePreset) ?? 'compound';
  const titleZh = String(params?.titleZh ?? '动态曲线');
  const titleEn = String(params?.titleEn ?? 'CURVE PLOT');
  const xAxisZh = String(params?.xAxisZh ?? '时间 / 进程');
  const xAxisEn = String(params?.xAxisEn ?? 'PROGRESS');
  const yAxisZh = String(params?.yAxisZh ?? '数值');
  const yAxisEn = String(params?.yAxisEn ?? 'VALUE');
  const calloutZh = String(params?.calloutZh ?? '关键点');
  const calloutEn = String(params?.calloutEn ?? 'PIVOT');
  const secondaryZh = String(params?.secondaryZh ?? '线性参照');
  const secondaryEn = String(params?.secondaryEn ?? 'LINEAR');

  drawCornerMeta(s, titleZh, titleEn);

  const padL = 52;
  const padR = 32;
  const padT = 38;
  const padB = 36;
  const plotW = Math.max(100, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);

  const toX = (nx: number) => padL + clamp(nx, 0, 1) * plotW;
  const toY = (ny: number) => padT + plotH - clamp(ny, 0, 1) * plotH;

  // Axes & light reference lines
  ctx.save();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const gy = padT + (i / 4) * plotH;
    ctx.beginPath();
    ctx.moveTo(padL, gy);
    ctx.lineTo(padL + plotW, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.lineStrong;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  // Axis captions
  ctx.font = fontMono(9, 500);
  ctx.fillStyle = theme.text3;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(formatLabel(xAxisZh, xAxisEn, labels), padL + plotW, padT + plotH + 10);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(formatLabel(yAxisZh, yAxisEn, labels), padL + 4, padT - 4);
  ctx.restore();

  const customPoints = params?.curvePoints as Array<[number, number]> | undefined;
  const baselinePoints = params?.baselinePoints as Array<[number, number]> | undefined;
  const evalY = (u: number): number => {
    if (preset === 'custom' && customPoints && customPoints.length >= 2) {
      return clamp(evalPiecewise(customPoints, u), 0.06, 0.95);
    }
    return evalCurvePreset(preset, u, t);
  };

  // Preset-specific visual enrichment
  if (preset === 'custom' && baselinePoints && baselinePoints.length >= 2) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const sx = toX(u);
      const sy = toY(clamp(evalPiecewise(baselinePoints, u), 0.06, 0.95));
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.font = fontMono(9, 400);
    ctx.fillStyle = theme.text3;
    ctx.textAlign = 'right';
    ctx.fillText(
      formatLabel(secondaryZh, secondaryEn, labels),
      toX(0.96),
      toY(clamp(evalPiecewise(baselinePoints, 0.85) + 0.07, 0.12, 0.94))
    );
    ctx.restore();
  } else if (preset === 'flow-channel') {
    // Shaded diagonal optimal flow corridor
    ctx.save();
    ctx.fillStyle = theme.accentSoft;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0.28));
    ctx.lineTo(toX(0.84), toY(0.98));
    ctx.lineTo(toX(1), toY(0.82));
    ctx.lineTo(toX(0.22), toY(0.05));
    ctx.closePath();
    ctx.fill();

    ctx.font = fontSans(11, 500);
    ctx.fillStyle = theme.text3;
    ctx.textAlign = 'left';
    ctx.fillText(formatLabel('焦虑区', 'Anxiety', labels), toX(0.08), toY(0.82));
    ctx.textAlign = 'right';
    ctx.fillText(formatLabel('倦怠区', 'Boredom', labels), toX(0.94), toY(0.18));
    ctx.restore();
  } else if (preset === 'compound' || preset === 'easing-spring' || preset === 'forgetting-curve') {
    // Dashed secondary baseline comparison
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const yVal =
        preset === 'forgetting-curve'
          ? 0.14 + 0.78 * Math.exp(-u / 0.16)
          : preset === 'easing-spring'
            ? 0.15 + u * 0.66
            : u * 0.55;
      const sx = toX(u);
      const sy = toY(yVal);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.font = fontMono(9, 400);
    ctx.fillStyle = theme.text3;
    ctx.textAlign = 'right';
    ctx.fillText(
      formatLabel(secondaryZh, secondaryEn, labels),
      toX(0.96),
      toY(preset === 'forgetting-curve' ? 0.18 : 0.45)
    );
    ctx.restore();
  } else if (preset === 'anchoring') {
    // Two distinct anchor horizontal reference lines (high vs low)
    const highAnchor = 0.82;
    const lowAnchor = 0.22;
    const trueVal = 0.52;
    const bias = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);

    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = theme.lineStrong;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(trueVal));
    ctx.lineTo(toX(1), toY(trueVal));
    ctx.stroke();
    ctx.restore();

    const estHigh = lerp(highAnchor, 0.66, easeInOut(bias));
    const estLow = lerp(lowAnchor, 0.38, easeInOut(bias));
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(toX(0.15), toY(highAnchor));
      ctx.quadraticCurveTo(toX(0.5), toY(highAnchor), toX(0.82), toY(estHigh));
      ctx.stroke();

      ctx.strokeStyle = theme.warn;
      ctx.beginPath();
      ctx.moveTo(toX(0.15), toY(lowAnchor));
      ctx.quadraticCurveTo(toX(0.5), toY(lowAnchor), toX(0.82), toY(estLow));
      ctx.stroke();

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(toX(0.82), toY(estHigh), 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.warn;
      ctx.beginPath();
      ctx.arc(toX(0.82), toY(estLow), 4, 0, Math.PI * 2);
      ctx.fill();
    }, 10);

    drawCallout(s, toX(0.15), toY(highAnchor), toX(0.32), toY(0.92), '高锚点', 'High Anchor', {
      highlight: true,
      align: 'left',
    });
    drawCallout(s, toX(0.15), toY(lowAnchor), toX(0.32), toY(0.1), '低锚点', 'Low Anchor', {
      align: 'left',
    });
    drawCallout(s, toX(0.82), toY(estHigh), toX(0.68), toY(0.76), calloutZh, calloutEn, {
      highlight: true,
      align: 'right',
    });
    return;
  }

  // Primary curve path
  const steps = 64;
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const v = evalY(u);
      const sx = toX(u);
      const sy = toY(v);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }, 10);

  // Moving highlighted point along curve (smooth periodic sweep so t=0 === t=1)
  const sweep = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
  let markerU = lerp(0.1, 0.9, sweep);
  if (preset === 'gradient-descent') {
    // Bouncing descent steps converging into minimum at u = 0.62, then resetting seamlessly
    markerU = lerp(0.12, 0.62, sweep);
  } else if (preset === 'amm-xyk') {
    markerU = lerp(0.24, 0.78, sweep);
  } else if (preset === 'flow-channel') {
    markerU = lerp(0.18, 0.85, sweep);
  }
  const markerV = evalY(markerU);
  const mx = toX(markerU);
  const my = toY(markerV);

  // Drop projection guidelines
  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.strokeStyle = hexToRgba(theme.accent, 0.45);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx, padT + plotH);
  ctx.moveTo(mx, my);
  ctx.lineTo(padL, my);
  ctx.stroke();
  ctx.restore();

  withGlow(ctx, theme, theme.accent, () => {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }, 12);

  // Callout positioned away from edges to avoid overlap
  const labelX = markerU > 0.58 ? mx - 28 : mx + 28;
  const labelY = markerV > 0.65 ? my + 24 : my - 22;
  drawCallout(s, mx, my, labelX, labelY, calloutZh, calloutEn, {
    highlight: true,
    align: markerU > 0.58 ? 'right' : 'left',
  });
};
