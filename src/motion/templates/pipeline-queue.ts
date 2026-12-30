import {
  clamp,
  drawArrow,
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

export interface PipelineStageDef {
  zh: string;
  en: string;
  subZh?: string;
  subEn?: string;
}

/**
 * B-class Template: pipeline-queue
 * Visualizes multi-stage pipelines, queue backpressure, DMA zero-copy bypass,
 * CORS preflight roundtrips, and bundle tree-shaking pruning.
 */
export const pipelineQueueScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const mode = String(params?.mode ?? 'backpressure'); // 'backpressure' | 'zero-copy' | 'cors' | 'tree-shaking'
  const titleZh = String(params?.titleZh ?? '管道与队列');
  const titleEn = String(params?.titleEn ?? 'PIPELINE & QUEUE');
  const stages = (params?.stages as PipelineStageDef[] | undefined) ?? [
    { zh: '生产者', en: 'Producer' },
    { zh: '有界队列', en: 'Buffer' },
    { zh: '消费者', en: 'Consumer' },
  ];

  drawCornerMeta(s, titleZh, titleEn);

  const cy = height * 0.54;
  const padX = 28;
  const totalW = width - padX * 2;
  const count = stages.length;
  const boxW = Math.min(110, (totalW - (count - 1) * 34) / count);
  const boxH = Math.min(72, height * 0.34);

  const centers = stages.map((_, i) => padX + boxW * 0.5 + (i * (totalW - boxW)) / Math.max(1, count - 1));

  // Mode-specific choreography
  const wave = pingPongEase(t); // 0 -> 1 -> 0 seamlessly

  // Draw stage boxes
  stages.forEach((st, i) => {
    const cx = centers[i];
    const isCongested = mode === 'backpressure' && i === 1 && wave > 0.55;
    const isBypassed = mode === 'zero-copy' && i === 1;
    const stroke = isCongested
      ? theme.warn
      : isBypassed
        ? theme.line
        : i === count - 1 && wave > 0.5
          ? theme.accent
          : theme.lineStrong;

    drawBox(ctx, cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH, {
      fill: isCongested
        ? hexToRgba(theme.warn, 0.14)
        : isBypassed
          ? hexToRgba(theme.text3, 0.04)
          : theme.surface,
      stroke,
      lineWidth: isCongested ? 1.6 : 1,
      dashed: isBypassed ? [3, 3] : undefined,
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontSans(11, 600);
    ctx.fillStyle = isBypassed ? theme.text3 : theme.text1;
    ctx.fillText(formatLabel(st.zh, st.en, labels), cx, st.subZh ? cy - 8 : cy);
    if (st.subZh || st.subEn) {
      ctx.font = fontMono(9, 400);
      ctx.fillStyle = isCongested ? theme.warn : theme.text3;
      ctx.fillText(formatLabel(st.subZh ?? '', st.subEn ?? '', labels), cx, cy + 10);
    }
    ctx.restore();
  });

  if (mode === 'backpressure') {
    // Queue fill slots inside center buffer box
    const bufX = centers[1] - boxW * 0.4;
    const bufW = boxW * 0.8;
    const fillLevel = clamp(0.25 + wave * 0.72, 0.2, 0.98);
    const fillColor = fillLevel > 0.75 ? theme.warn : theme.accent;
    ctx.fillStyle = hexToRgba(fillColor, 0.28);
    ctx.fillRect(bufX, cy + boxH * 0.22, bufW * fillLevel, 7);
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(bufX, cy + boxH * 0.22, bufW, 7);

    // Forward arrows
    drawArrow(ctx, centers[0] + boxW * 0.52, cy - 8, centers[1] - boxW * 0.52, cy - 8, theme.accent, 1.5);
    drawArrow(ctx, centers[1] + boxW * 0.52, cy - 8, centers[2] - boxW * 0.52, cy - 8, theme.lineStrong, 1.2);

    // Backpressure feedback arrow when buffer fills up
    if (wave > 0.4) {
      withGlow(ctx, theme, theme.warn, () => {
        drawArrow(ctx, centers[1] - boxW * 0.52, cy + 16, centers[0] + boxW * 0.52, cy + 16, theme.warn, 1.6);
      }, 10);
      ctx.save();
      ctx.font = fontMono(9, 500);
      ctx.fillStyle = theme.warn;
      ctx.textAlign = 'center';
      ctx.fillText(
        s.hideTitle
          ? formatLabel('上游限速反馈信号', 'THROTTLE FEEDBACK', labels)
          : formatLabel('反压降速信号', 'BACKPRESSURE', labels),
        (centers[0] + centers[1]) * 0.5,
        cy + 32
      );
      ctx.restore();
    }

    // Animated packets
    for (let k = 0; k < 3; k++) {
      const p = (t + k / 3) % 1;
      const px = lerp(centers[0] + boxW * 0.54, centers[1] - boxW * 0.54, p);
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(px, cy - 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'zero-copy') {
    // Curved DMA bypass arc jumping directly from Disk/PageCache (0) to NIC Socket (last) skipping User Space (1)
    const xStart = centers[0] + boxW * 0.25;
    const xEnd = centers[count - 1] - boxW * 0.25;
    const arcY = cy - boxH * 0.5 - 38;
    ctx.save();
    withGlow(ctx, theme, theme.accent, () => {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(xStart, cy - boxH * 0.52);
      ctx.quadraticCurveTo((xStart + xEnd) * 0.5, arcY, xEnd, cy - boxH * 0.52);
      ctx.stroke();
    }, 12);

    // Moving DMA descriptor packet along quadratic Bezier
    const u = t;
    const inv = 1 - u;
    const px = inv * inv * xStart + 2 * inv * u * ((xStart + xEnd) * 0.5) + u * u * xEnd;
    const py =
      inv * inv * (cy - boxH * 0.52) + 2 * inv * u * arcY + u * u * (cy - boxH * 0.52);
    withGlow(ctx, theme, theme.accent, () => {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
    }, 12);

    ctx.font = fontMono(10, 500);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(
      formatLabel('sendfile() 内核直传 · 跳过用户态拷贝', 'DMA KERNEL BYPASS', labels),
      width * 0.5,
      arcY + 6
    );
    ctx.restore();
  } else if (mode === 'cors') {
    // 2-roundtrip preflight OPTIONS -> 204 -> Actual POST -> 200
    const leftX = centers[0] + boxW * 0.54;
    const rightX = centers[count - 1] - boxW * 0.54;
    const lanes = [
      { y: cy - 30, dir: 1, start: 0.0, end: 0.24, zh: '1. OPTIONS 预检', en: '1. OPTIONS Preflight', col: theme.warn },
      { y: cy - 10, dir: -1, start: 0.25, end: 0.48, zh: '2. Allow-Origin 允许', en: '2. 204 Allow Headers', col: theme.warn },
      { y: cy + 14, dir: 1, start: 0.52, end: 0.74, zh: '3. 正式请求', en: '3. Actual Request', col: theme.accent },
      { y: cy + 34, dir: -1, start: 0.76, end: 0.98, zh: '4. 200 数据返回', en: '4. 200 Response', col: theme.accent },
    ];
    for (const lane of lanes) {
      const active = t >= lane.start && t <= lane.end;
      const sx = lane.dir > 0 ? leftX : rightX;
      const ex = lane.dir > 0 ? rightX : leftX;
      drawArrow(ctx, sx, lane.y, ex, lane.y, active ? lane.col : theme.line, active ? 1.6 : 1, 6);
      if (active) {
        const p = (t - lane.start) / (lane.end - lane.start);
        const px = lerp(sx, ex, p);
        withGlow(ctx, theme, lane.col, () => {
          ctx.fillStyle = lane.col;
          ctx.beginPath();
          ctx.arc(px, lane.y, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }, 10);
      }
      ctx.save();
      ctx.font = fontMono(9, 500);
      ctx.fillStyle = active ? lane.col : theme.text3;
      ctx.textAlign = 'center';
      ctx.fillText(formatLabel(lane.zh, lane.en, labels), (leftX + rightX) * 0.5, lane.y - 4);
      ctx.restore();
    }
  } else if (mode === 'flow') {
    // Generic multi-stage flow with optional feedback return loop
    const flowLabelZh = String(params?.flowLabelZh ?? '正向传递');
    const flowLabelEn = String(params?.flowLabelEn ?? 'FORWARD FLOW');
    const feedbackZh = params?.feedbackZh ? String(params.feedbackZh) : '';
    const feedbackEn = params?.feedbackEn ? String(params.feedbackEn) : '';

    for (let i = 0; i < count - 1; i++) {
      const segStart = i / Math.max(1, count - 1);
      const segEnd = (i + 1) / Math.max(1, count - 1);
      const activeSeg = t >= segStart && t <= segEnd;
      const sx = centers[i] + boxW * 0.52;
      const ex = centers[i + 1] - boxW * 0.52;
      drawArrow(ctx, sx, cy, ex, cy, activeSeg ? theme.accent : theme.lineStrong, activeSeg ? 1.7 : 1.2);
      if (activeSeg) {
        const local = (t - segStart) / Math.max(1e-4, segEnd - segStart);
        const px = lerp(sx, ex, local);
        withGlow(ctx, theme, theme.accent, () => {
          ctx.fillStyle = theme.accent;
          ctx.beginPath();
          ctx.arc(px, cy, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }, 10);
      }
    }

    ctx.save();
    ctx.font = fontMono(9.5, 500);
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.fillText(
      s.hideTitle ? formatLabel('阶段推进流', 'STAGE FLOW', labels) : formatLabel(flowLabelZh, flowLabelEn, labels),
      width * 0.5,
      cy - boxH * 0.5 - 16
    );

    if (feedbackZh || feedbackEn) {
      const fx1 = centers[count - 1];
      const fx0 = centers[0];
      const fy = cy + boxH * 0.5 + 26;
      ctx.strokeStyle = wave > 0.45 ? theme.warn : theme.lineStrong;
      ctx.lineWidth = wave > 0.45 ? 1.5 : 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(fx1, cy + boxH * 0.52);
      ctx.lineTo(fx1, fy);
      ctx.lineTo(fx0, fy);
      ctx.lineTo(fx0, cy + boxH * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = wave > 0.45 ? theme.warn : theme.text3;
      ctx.fillText(
        s.hideTitle ? formatLabel('闭环调控反馈', 'FEEDBACK LOOP', labels) : formatLabel(feedbackZh, feedbackEn, labels),
        width * 0.5,
        fy + 14
      );
    }
    ctx.restore();
  } else {
    // Tree shaking: live vs dead exports pruned into compact bundle
    const prune = wave;
    for (let i = 0; i < count - 1; i++) {
      drawArrow(
        ctx,
        centers[i] + boxW * 0.52,
        cy,
        centers[i + 1] - boxW * 0.52,
        cy,
        theme.accent,
        1.5
      );
    }
    const deadY = cy + boxH * 0.5 + 16 + prune * 18;
    ctx.save();
    ctx.globalAlpha = 1 - prune * 0.78;
    drawBox(ctx, centers[1] - 42, deadY, 84, 22, {
      fill: hexToRgba(theme.danger, 0.1),
      stroke: theme.danger,
      dashed: [3, 3],
    });
    ctx.font = fontMono(9, 500);
    ctx.fillStyle = theme.danger;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatLabel('未使用导出 (摇落)', 'DEAD CODE', labels), centers[1], deadY + 11);
    ctx.restore();
  }
};
