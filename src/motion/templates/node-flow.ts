import {
  drawArrow,
  drawBackdrop,
  drawBox,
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

export interface FlowNodeDef {
  id: string;
  x: number; // normalized 0.1..0.9
  y: number; // normalized 0.2..0.85
  w?: number;
  h?: number;
  zh: string;
  en: string;
  subZh?: string;
  subEn?: string;
  highlightPhase?: [number, number];
  dimmed?: boolean;
}

export interface FlowEdgeDef {
  from: string;
  to: string;
  start: number;
  end: number;
  labelZh?: string;
  labelEn?: string;
  dashed?: boolean;
  accent?: boolean;
}

/**
 * B-class Template: node-flow
 * Directed graph with eased glowing signal packets traversing edges and illuminating stages.
 */
export const nodeFlowScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const titleZh = String(params?.titleZh ?? '节点流转');
  const titleEn = String(params?.titleEn ?? 'NODE FLOW');
  const nodes = (params?.nodes as FlowNodeDef[] | undefined) ?? [
    { id: 'a', x: 0.2, y: 0.5, zh: '输入', en: 'Input', highlightPhase: [0, 0.35] },
    { id: 'b', x: 0.5, y: 0.5, zh: '处理', en: 'Process', highlightPhase: [0.3, 0.7] },
    { id: 'c', x: 0.8, y: 0.5, zh: '输出', en: 'Output', highlightPhase: [0.65, 1] },
  ];
  const edges = (params?.edges as FlowEdgeDef[] | undefined) ?? [
    { from: 'a', to: 'b', start: 0.08, end: 0.42, accent: true },
    { from: 'b', to: 'c', start: 0.48, end: 0.85, accent: true },
  ];

  drawCornerMeta(s, titleZh, titleEn);

  const nodeMap = new Map<string, { cx: number; cy: number; w: number; h: number; def: FlowNodeDef }>();
  for (const n of nodes) {
    const cx = n.x * width;
    const cy = n.y * height;
    const w = (n.w ?? 0.185) * width;
    const h = Math.max(38, (n.h ?? 0.19) * height);
    nodeMap.set(n.id, { cx, cy, w, h, def: n });
  }

  // Draw edges and animated packets
  for (const edge of edges) {
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;

    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Trim endpoints to box perimeter cleanly
    const trimA = Math.min(a.w * 0.52, a.h * 0.58);
    const trimB = Math.min(b.w * 0.52, b.h * 0.58);
    const x1 = a.cx + ux * trimA;
    const y1 = a.cy + uy * trimA;
    const x2 = b.cx - ux * trimB;
    const y2 = b.cy - uy * trimB;

    const active = t >= edge.start && t <= edge.end;
    const local = active ? easeInOut((t - edge.start) / Math.max(1e-4, edge.end - edge.start)) : 0;

    ctx.save();
    if (edge.dashed) ctx.setLineDash([4, 4]);
    drawArrow(
      ctx,
      x1,
      y1,
      x2,
      y2,
      active ? theme.accent : edge.accent ? theme.lineStrong : theme.line,
      active ? 1.6 : 1,
      7
    );
    ctx.restore();

    if (edge.labelZh || edge.labelEn) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 8;
      ctx.save();
      ctx.font = fontMono(9, 500);
      ctx.fillStyle = active ? theme.accent : theme.text3;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatLabel(edge.labelZh ?? '', edge.labelEn ?? '', labels), mx, my);
      ctx.restore();
    }

    if (active) {
      const px = lerp(x1, x2, local);
      const py = lerp(y1, y2, local);
      withGlow(ctx, theme, theme.accent, () => {
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }, 12);
    }
  }

  // Draw nodes
  for (const { cx, cy, w, h, def } of nodeMap.values()) {
    const active = def.highlightPhase
      ? t >= def.highlightPhase[0] && t <= def.highlightPhase[1]
      : false;
    const stroke = active ? theme.accent : def.dimmed ? theme.line : theme.lineStrong;
    const fill = active
      ? theme.accentSoft
      : def.dimmed
        ? hexToRgba(theme.text3, 0.05)
        : theme.surface;

    const renderNode = () => {
      drawBox(ctx, cx - w * 0.5, cy - h * 0.5, w, h, {
        fill,
        stroke,
        lineWidth: active ? 1.6 : 1,
        dashed: def.dimmed ? [3, 3] : undefined,
      });
    };

    if (active) withGlow(ctx, theme, theme.accent, renderNode, 12);
    else renderNode();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontSans(10.5, active ? 600 : 500);
    ctx.fillStyle = def.dimmed ? theme.text3 : active ? theme.text1 : theme.text2;
    const hasSub = Boolean(def.subZh || def.subEn);
    ctx.fillText(
      formatLabel(def.zh, def.en, labels),
      cx,
      hasSub ? cy - 7 : cy
    );
    if (hasSub) {
      ctx.font = fontMono(8.5, 400);
      ctx.fillStyle = active ? theme.accent : theme.text3;
      ctx.fillText(formatLabel(def.subZh ?? '', def.subEn ?? '', labels), cx, cy + 8);
    }
    ctx.restore();
  }
};
