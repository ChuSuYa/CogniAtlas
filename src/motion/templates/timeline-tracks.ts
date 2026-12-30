import {
  clamp,
  drawBackdrop,
  drawBox,
  drawCornerMeta,
  easeOut,
  fontMono,
  fontSans,
  formatLabel,
  hexToRgba,
  loopT,
  withGlow,
  type Scene,
} from '../kit';

export interface TimelineTrackItem {
  labelZh: string;
  labelEn: string;
  kind: 'pulses' | 'blocks' | 'envelope' | 'beat';
  events?: Array<{
    t: number;
    dur?: number;
    labelZh?: string;
    labelEn?: string;
    accent?: boolean;
    dim?: boolean;
  }>;
  envelopePoints?: Array<[number, number]>; // [x 0..1, y 0..1]
}

/**
 * B-class Template: timeline-tracks
 * Multi-track editorial timeline supporting event bursts, clip segments, and ADSR-style envelopes.
 */
export const timelineTracksScene: Scene = (s) => {
  const { ctx, width, height, theme, labels, params } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const titleZh = String(params?.titleZh ?? '多轨时间线');
  const titleEn = String(params?.titleEn ?? 'TIMELINE TRACKS');
  const tracks = (params?.tracks as TimelineTrackItem[] | undefined) ?? [
    {
      labelZh: '输入事件',
      labelEn: 'INPUT',
      kind: 'pulses',
      events: [{ t: 0.12 }, { t: 0.19 }, { t: 0.27 }, { t: 0.56 }, { t: 0.63 }],
    },
    {
      labelZh: '输出触发',
      labelEn: 'OUTPUT',
      kind: 'pulses',
      events: [
        { t: 0.42, accent: true, labelZh: '执行', labelEn: 'FIRE' },
        { t: 0.8, accent: true, labelZh: '执行', labelEn: 'FIRE' },
      ],
    },
  ];

  drawCornerMeta(s, titleZh, titleEn, `T=${t.toFixed(2)}`);

  const leftPad = Math.max(92, width * 0.21);
  const rightPad = 24;
  const topPad = 42;
  const bottomPad = 26;
  const trackW = Math.max(120, width - leftPad - rightPad);
  const availH = Math.max(80, height - topPad - bottomPad);
  const rowGap = 12;
  const rowH = Math.max(24, (availH - rowGap * (tracks.length - 1)) / tracks.length);

  // Time ruler ticks at top
  ctx.save();
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftPad, topPad - 8);
  ctx.lineTo(leftPad + trackW, topPad - 8);
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const x = leftPad + (i / 4) * trackW;
    ctx.beginPath();
    ctx.moveTo(x, topPad - 12);
    ctx.lineTo(x, topPad - 6);
    ctx.stroke();
  }
  ctx.restore();

  tracks.forEach((tr, idx) => {
    const y = topPad + idx * (rowH + rowGap);

    // Track label
    ctx.save();
    ctx.font = fontSans(11, 500);
    ctx.fillStyle = theme.text2;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatLabel(tr.labelZh, tr.labelEn, labels), leftPad - 12, y + rowH * 0.5);
    ctx.restore();

    // Track lane box
    drawBox(ctx, leftPad, y, trackW, rowH, {
      fill: hexToRgba(theme.mode === 'dark' ? '#FFFFFF' : '#000000', 0.02),
      stroke: theme.line,
      lineWidth: 1,
    });

    if (tr.kind === 'envelope' && tr.envelopePoints && tr.envelopePoints.length >= 2) {
      const pts = tr.envelopePoints;
      // Compute active envelope height at current t
      let curY = pts[0][1];
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        if (t >= x0 && t <= x1) {
          const local = (t - x0) / Math.max(1e-4, x1 - x0);
          curY = y0 + (y1 - y0) * easeOut(local);
          break;
        }
      }

      // Draw full reference curve + glowing filled progress up to playhead
      ctx.save();
      ctx.beginPath();
      pts.forEach(([px, py], pIdx) => {
        const sx = leftPad + px * trackW;
        const sy = y + rowH - 4 - py * (rowH - 8);
        if (pIdx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = theme.lineStrong;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Active traced envelope path
      withGlow(ctx, theme, theme.accent, () => {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = pts[i];
          if (px <= t) {
            const sx = leftPad + px * trackW;
            const sy = y + rowH - 4 - py * (rowH - 8);
            if (!started) {
              ctx.moveTo(sx, sy);
              started = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          }
        }
        const headX = leftPad + t * trackW;
        const headY = y + rowH - 4 - curY * (rowH - 8);
        if (!started) ctx.moveTo(leftPad, y + rowH - 4);
        ctx.lineTo(headX, headY);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(headX, headY, 3.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Stage labels along envelope segments
      if (tr.events) {
        tr.events.forEach((ev) => {
          const ex = leftPad + ev.t * trackW;
          ctx.font = fontMono(9, 500);
          ctx.fillStyle = t >= ev.t ? theme.accent : theme.text3;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(formatLabel(ev.labelZh ?? '', ev.labelEn ?? '', labels), ex, y + 4);
        });
      }
      ctx.restore();
    } else if (tr.kind === 'blocks' && tr.events) {
      tr.events.forEach((ev) => {
        const bx = leftPad + ev.t * trackW;
        const bw = Math.max(8, (ev.dur ?? 0.14) * trackW);
        const active = t >= ev.t && t <= ev.t + (ev.dur ?? 0.14);
        const passed = t > ev.t + (ev.dur ?? 0.14);
        const col = ev.accent ? theme.accent : ev.dim ? theme.text3 : theme.text2;
        const drawBlock = () => {
          drawBox(ctx, bx + 1, y + 4, bw - 2, rowH - 8, {
            fill: active
              ? hexToRgba(theme.accent, 0.28)
              : passed
                ? hexToRgba(col, 0.14)
                : hexToRgba(col, 0.06),
            stroke: active ? theme.accent : col,
            lineWidth: active ? 1.5 : 1,
          });
        };
        if (active) withGlow(ctx, theme, theme.accent, drawBlock, 10);
        else drawBlock();

        if (ev.labelZh || ev.labelEn) {
          ctx.save();
          ctx.font = fontSans(10, 500);
          ctx.fillStyle = active ? theme.text1 : theme.text2;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            formatLabel(ev.labelZh ?? '', ev.labelEn ?? '', labels),
            bx + bw * 0.5,
            y + rowH * 0.5
          );
          ctx.restore();
        }
      });
    } else if (tr.events) {
      // Pulses / beats
      tr.events.forEach((ev) => {
        const px = leftPad + ev.t * trackW;
        const dist = t - ev.t;
        const hit = dist >= 0 && dist < 0.1;
        const ring = hit ? easeOut(dist / 0.1) : 0;
        const col = ev.accent ? theme.accent : ev.dim ? theme.text3 : theme.text2;

        // Optional cooldown window bar
        if (ev.dur && ev.dur > 0) {
          const cw = ev.dur * trackW;
          const fillW = dist > 0 ? clamp(dist / ev.dur, 0, 1) * cw : 0;
          drawBox(ctx, px, y + rowH * 0.32, cw, rowH * 0.36, {
            fill: hexToRgba(col, 0.06),
            stroke: hexToRgba(col, 0.35),
            dashed: [3, 3],
          });
          if (fillW > 0.5) {
            ctx.fillStyle = hexToRgba(theme.accent, 0.22);
            ctx.fillRect(px, y + rowH * 0.32, fillW, rowH * 0.36);
          }
        }

        const drawPulse = () => {
          ctx.strokeStyle = hit ? theme.accent : col;
          ctx.lineWidth = ev.accent || hit ? 2 : 1.2;
          ctx.beginPath();
          ctx.moveTo(px, y + 6);
          ctx.lineTo(px, y + rowH - 6);
          ctx.stroke();

          ctx.fillStyle = hit ? theme.accent : col;
          ctx.beginPath();
          ctx.arc(px, y + rowH * 0.5, ev.accent ? 3.5 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        };

        if (hit || ev.accent) withGlow(ctx, theme, theme.accent, drawPulse, hit ? 12 : 6);
        else drawPulse();

        if (hit && ring > 0) {
          ctx.save();
          ctx.strokeStyle = hexToRgba(theme.accent, (1 - ring) * 0.7);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, y + rowH * 0.5, 4 + ring * 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (ev.labelZh || ev.labelEn) {
          ctx.save();
          ctx.font = fontMono(9, 500);
          ctx.fillStyle = hit ? theme.accent : theme.text3;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(formatLabel(ev.labelZh ?? '', ev.labelEn ?? '', labels), px, y + rowH - 2);
          ctx.restore();
        }
      });
    }
  });

  // Linear Playhead sweeping smoothly across all tracks (only linear element allowed per Section 6.2)
  const headX = leftPad + t * trackW;
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(headX, topPad - 12);
    ctx.lineTo(headX, topPad + availH + 4);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.moveTo(headX - 4, topPad - 14);
    ctx.lineTo(headX + 4, topPad - 14);
    ctx.lineTo(headX, topPad - 8);
    ctx.closePath();
    ctx.fill();
  }, 10);
};
