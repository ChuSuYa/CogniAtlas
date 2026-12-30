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

type GeoMode = 'subdivision' | 'topology-loops' | 'boolean' | 'bezier-nurbs';

/**
 * B-class Template: geo-transform
 * 2.5D geometric transformations: Catmull-Clark subdivision, edge loops, CSG Booleans, and Bezier/NURBS curves.
 */
export const geoTransformScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const mode = (params?.mode as GeoMode) ?? 'subdivision';
  const titleZh = String(params?.titleZh ?? '几何变换');
  const titleEn = String(params?.titleEn ?? 'GEO TRANSFORM');
  drawCornerMeta(s, titleZh, titleEn);

  const cx = width * 0.5;
  const cy = height * 0.54;
  const wave = pingPongEase(t);

  if (mode === 'subdivision') {
    // Low-poly control cage morphing smoothly into subdivided smooth silhouette
    const r = Math.min(width, height) * 0.28;
    const cagePts: Array<[number, number]> = [
      [cx - r, cy - r * 0.85],
      [cx + r, cy - r * 0.85],
      [cx + r * 1.1, cy + r * 0.8],
      [cx - r * 1.1, cy + r * 0.8],
    ];

    // Draw dashed coarse control cage
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    cagePts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Iterative Chaikin corner cutting controlled by wave (0 -> 3 levels)
    const levels = wave < 0.25 ? 0 : wave < 0.6 ? 1 : 3;
    let poly = cagePts;
    for (let lv = 0; lv < levels; lv++) {
      const next: Array<[number, number]> = [];
      for (let i = 0; i < poly.length; i++) {
        const p0 = poly[i];
        const p1 = poly[(i + 1) % poly.length];
        next.push([lerp(p0[0], p1[0], 0.25), lerp(p0[1], p1[1], 0.25)]);
        next.push([lerp(p0[0], p1[0], 0.75), lerp(p0[1], p1[1], 0.75)]);
      }
      poly = next;
    }

    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accentSoft;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }, 12);

    // Vertices
    for (const [vx, vy] of poly) {
      ctx.fillStyle = theme.text1;
      ctx.beginPath();
      ctx.arc(vx, vy, levels === 0 ? 3.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawCallout(
      s,
      cagePts[0][0],
      cagePts[0][1],
      cagePts[0][0] - 18,
      cagePts[0][1] - 10,
      '控制笼',
      'Control Cage',
      { align: 'right' }
    );
    drawCallout(
      s,
      poly[0][0],
      poly[0][1],
      cx + r + 18,
      cy,
      `细分 Lv.${levels}`,
      `SubD Lv.${levels}`,
      { highlight: true, align: 'left' }
    );
  } else if (mode === 'topology-loops') {
    // Quad mesh grid bending smoothly along concentric edge loops
    const cols = 6;
    const rows = 4;
    const gw = Math.min(width * 0.62, 260);
    const gh = Math.min(height * 0.48, 128);
    const ox = cx - gw * 0.5;
    const oy = cy - gh * 0.5;
    const bend = Math.sin(t * Math.PI * 2) * 18;

    const pt = (c: number, r: number): [number, number] => {
      const u = c / cols;
      const v = r / rows;
      const x = ox + u * gw;
      const arc = Math.sin(u * Math.PI) * bend;
      const y = oy + v * gh + arc;
      return [x, y];
    };

    ctx.save();
    for (let r = 0; r <= rows; r++) {
      const isHighlightLoop = r === 2;
      const drawRow = () => {
        ctx.strokeStyle = isHighlightLoop ? theme.accent : theme.lineStrong;
        ctx.lineWidth = isHighlightLoop ? 2 : 1;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const [x, y] = pt(c, r);
          if (c === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      if (isHighlightLoop) withGlow(ctx, theme, theme.accent, drawRow, 10);
      else drawRow();
    }
    for (let c = 0; c <= cols; c++) {
      ctx.strokeStyle = c === 3 ? theme.accent : theme.lineStrong;
      ctx.lineWidth = c === 3 ? 1.6 : 1;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const [x, y] = pt(c, r);
        if (r === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    const [lx, ly] = pt(5, 2);
    drawCallout(s, lx, ly, lx + 26, ly - 16, '四边面循环边', 'Quad Edge Loop', {
      highlight: true,
      align: 'left',
    });
  } else if (mode === 'boolean') {
    // CSG operations cycling smoothly through Union -> Difference -> Intersection
    const r = Math.min(width, height) * 0.22;
    const ax = cx - r * 0.55;
    const bx = cx + r * 0.55;
    const opIdx = t < 0.33 ? 0 : t < 0.66 ? 1 : 2;
    const opLabelZh = opIdx === 0 ? '并集 A ∪ B' : opIdx === 1 ? '差集 A − B' : '交集 A ∩ B';
    const opLabelEn = opIdx === 0 ? 'UNION' : opIdx === 1 ? 'DIFFERENCE' : 'INTERSECT';

    ctx.save();
    // Base shape A (square)
    ctx.fillStyle =
      opIdx === 0 || opIdx === 1 ? theme.accentSoft : hexToRgba(theme.text3, 0.06);
    ctx.strokeStyle = opIdx === 0 || opIdx === 1 ? theme.accent : theme.lineStrong;
    ctx.lineWidth = 1.5;
    ctx.fillRect(ax - r, cy - r, r * 2, r * 2);
    ctx.strokeRect(ax - r, cy - r, r * 2, r * 2);

    // Shape B (circle)
    ctx.beginPath();
    ctx.arc(bx, cy, r * 0.95, 0, Math.PI * 2);
    if (opIdx === 0) {
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
    } else if (opIdx === 1) {
      ctx.fillStyle = theme.bg;
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = theme.warn;
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = theme.lineStrong;
      ctx.stroke();
      // Clip A and fill B to highlight exact intersection
      ctx.save();
      ctx.beginPath();
      ctx.rect(ax - r, cy - r, r * 2, r * 2);
      ctx.clip();
      withGlow(ctx, theme, theme.accent, () => {
        ctx.fillStyle = hexToRgba(theme.accent, 0.35);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, cy, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }, 10);
      ctx.restore();
    }

    ctx.font = fontMono(11, 600);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(formatLabel(opLabelZh, opLabelEn, labels), cx, cy + r + 26);
    ctx.restore();
  } else {
    // Cubic Bezier De Casteljau construction live along wave u
    const u = lerp(0.08, 0.92, wave);
    const p0: [number, number] = [width * 0.16, height * 0.72];
    const p1: [number, number] = [width * 0.34, height * 0.22];
    const p2: [number, number] = [width * 0.68, height * 0.24];
    const p3: [number, number] = [width * 0.84, height * 0.72];

    const mixPt = (a: [number, number], b: [number, number], f: number): [number, number] => [
      lerp(a[0], b[0], f),
      lerp(a[1], b[1], f),
    ];

    const q0 = mixPt(p0, p1, u);
    const q1 = mixPt(p1, p2, u);
    const q2 = mixPt(p2, p3, u);
    const r0 = mixPt(q0, q1, u);
    const r1 = mixPt(q1, q2, u);
    const ptOnCurve = mixPt(r0, r1, u);

    ctx.save();
    // Control polygon
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = theme.lineStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(...p0);
    ctx.lineTo(...p1);
    ctx.lineTo(...p2);
    ctx.lineTo(...p3);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tangent / De Casteljau construction struts
    ctx.strokeStyle = hexToRgba(theme.warn, 0.6);
    ctx.beginPath();
    ctx.moveTo(...q0);
    ctx.lineTo(...q1);
    ctx.lineTo(...q2);
    ctx.stroke();

    ctx.strokeStyle = theme.text2;
    ctx.beginPath();
    ctx.moveTo(...r0);
    ctx.lineTo(...r1);
    ctx.stroke();

    // Main Bezier curve
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(...p0);
      ctx.bezierCurveTo(...p1, ...p2, ...p3);
      ctx.stroke();

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(ptOnCurve[0], ptOnCurve[1], 4.2, 0, Math.PI * 2);
      ctx.fill();
    }, 12);

    // Control handles
    for (const p of [p0, p1, p2, p3]) {
      ctx.fillStyle = theme.surface;
      ctx.strokeStyle = theme.text1;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    drawCallout(s, p1[0], p1[1], p1[0] - 24, p1[1] - 4, '控制点 P1', 'Control P1', {
      align: 'right',
    });
    drawCallout(
      s,
      ptOnCurve[0],
      ptOnCurve[1],
      ptOnCurve[0] + 24,
      ptOnCurve[1] + 22,
      `曲线点 u=${u.toFixed(2)}`,
      `B(u=${u.toFixed(2)})`,
      { highlight: true, align: 'left' }
    );
  }
};
