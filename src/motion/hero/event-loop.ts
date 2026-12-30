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

/**
 * A-class Hero Scene 03: JavaScript Event Loop
 * Visualizes Call Stack, Web APIs, Microtask Queue (Promise — drained completely first),
 * Macrotask Queue (setTimeout), and the spinning Event Loop arbiter.
 */
export const eventLoopScene: Scene = (s) => {
  const { ctx, width, height, theme, labels } = s;
  const t = loopT(s.t);
  drawBackdrop(s);

  const phaseIdx = t < 0.25 ? 0 : t < 0.5 ? 1 : t < 0.75 ? 2 : 3;
  const phaseTitlesZh = ['1. 同步入栈执行', '2. 异步交由 Web APIs', '3. 优先清空微任务队列', '4. 取下一个宏任务'];
  const phaseTitlesEn = ['1. CALL STACK SYNC', '2. WEB APIS OFFLOAD', '3. DRAIN MICROTASKS', '4. NEXT MACROTASK'];

  drawCornerMeta(s, '事件循环', 'EVENT LOOP', formatLabel(phaseTitlesZh[phaseIdx], phaseTitlesEn[phaseIdx], labels));

  const padX = 20;
  const topY = 40;
  const availW = width - padX * 2;
  const availH = height - topY - 22;

  // Layout boxes
  const stackX = padX;
  const stackY = topY;
  const stackW = availW * 0.29;
  const stackH = availH * 0.62;

  const apiX = padX + availW * 0.68;
  const apiY = topY;
  const apiW = availW * 0.32;
  const apiH = availH * 0.36;

  const microX = padX + availW * 0.36;
  const microY = topY + availH * 0.48;
  const microW = availW * 0.64;
  const microH = availH * 0.22;

  const macroX = microX;
  const macroY = topY + availH * 0.76;
  const macroW = microW;
  const macroH = availH * 0.22;

  // Draw containers
  const drawContainer = (x: number, y: number, w: number, h: number, zh: string, en: string, active: boolean) => {
    const fn = () =>
      drawBox(ctx, x, y, w, h, {
        fill: active ? theme.accentSoft : theme.surface,
        stroke: active ? theme.accent : theme.lineStrong,
        lineWidth: active ? 1.5 : 1,
      });
    if (active) withGlow(ctx, theme, theme.accent, fn, 10);
    else fn();

    ctx.save();
    ctx.font = fontMono(9, 600);
    ctx.fillStyle = active ? theme.accent : theme.text3;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(formatLabel(zh, en, labels), x + 8, y + 6);
    ctx.restore();
  };

  drawContainer(stackX, stackY, stackW, stackH, '调用栈', 'CALL STACK', phaseIdx === 0 || phaseIdx === 2 || phaseIdx === 3);
  drawContainer(apiX, apiY, apiW, apiH, '宿主 Web APIs', 'WEB APIS', phaseIdx === 1);
  drawContainer(microX, microY, microW, microH, '微任务 (VIP)', 'MICROTASKS', phaseIdx === 2);
  drawContainer(macroX, macroY, macroW, macroH, '宏任务队列', 'MACROTASKS', phaseIdx === 3);

  // Rotating Event Loop Hub at bottom-left
  const loopCx = stackX + stackW * 0.5;
  const loopCy = topY + availH * 0.82;
  const loopR = Math.min(stackW * 0.25, availH * 0.14);

  ctx.save();
  withGlow(ctx, theme, theme.accent, () => {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.6;
    const angle = t * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(loopCx, loopCy, loopR, angle, angle + Math.PI * 1.45);
    ctx.stroke();

    // Orbiting arrow tip
    const tipA = angle + Math.PI * 1.45;
    const tx = loopCx + Math.cos(tipA) * loopR;
    const ty = loopCy + Math.sin(tipA) * loopR;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fill();
  }, 10);
  ctx.font = fontMono(8, 500);
  ctx.fillStyle = theme.text2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatLabel('循环', 'LOOP', labels), loopCx, loopCy);
  ctx.restore();

  // Connecting flow arrows
  drawArrow(ctx, stackX + stackW + 4, stackY + 34, apiX - 4, apiY + 34, phaseIdx === 1 ? theme.accent : theme.line, 1.2, 6);
  drawArrow(ctx, microX - 4, microY + microH * 0.5, loopCx + loopR + 8, loopCy - 6, phaseIdx === 2 ? theme.accent : theme.line, 1.3, 6);
  drawArrow(ctx, macroX - 4, macroY + macroH * 0.5, loopCx + loopR + 8, loopCy + 6, phaseIdx === 3 ? theme.accent : theme.line, 1.2, 6);
  drawArrow(ctx, loopCx, loopCy - loopR - 4, loopCx, stackY + stackH + 4, phaseIdx >= 2 ? theme.accent : theme.line, 1.3, 6);

  // Task pills moving cleanly through each phase
  const drawTaskPill = (cx: number, cy: number, text: string, color: string) => {
    const pw = Math.min(82, stackW - 14);
    const ph = Math.max(16, Math.min(20, microH * 0.44));
    withGlow(ctx, theme, color, () => {
      drawBox(ctx, cx - pw * 0.5, cy - ph * 0.5, pw, ph, {
        fill: hexToRgba(color, 0.2),
        stroke: color,
        lineWidth: 1.3,
      });
    }, 8);
    ctx.save();
    ctx.font = fontSans(9.5, 600);
    ctx.fillStyle = theme.text1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy);
    ctx.restore();
  };

  const microPillY = microY + Math.max(25, microH * 0.68);
  const macroPillY = macroY + Math.max(25, macroH * 0.68);
  const apiPillY = apiY + Math.max(26, apiH * 0.66);

  if (phaseIdx === 0) {
    const p = easeInOut(t / 0.25);
    drawTaskPill(stackX + stackW * 0.5, lerp(stackY + 30, stackY + stackH - 18, p), 'main()', theme.accent);
    drawTaskPill(microX + microW * 0.5, microPillY, 'Promise', theme.warn);
    drawTaskPill(macroX + macroW * 0.5, macroPillY, 'Timer', theme.text2);
  } else if (phaseIdx === 1) {
    const p = easeInOut((t - 0.25) / 0.25);
    drawTaskPill(
      lerp(stackX + stackW * 0.5, apiX + apiW * 0.5, p),
      lerp(stackY + 46, apiPillY, p),
      'fetch()',
      theme.accent
    );
    drawTaskPill(microX + microW * 0.5, microPillY, 'Promise', theme.warn);
    drawTaskPill(macroX + macroW * 0.5, macroPillY, 'Timer', theme.text2);
  } else if (phaseIdx === 2) {
    const p = easeInOut((t - 0.5) / 0.25);
    drawTaskPill(
      lerp(microX + microW * 0.5, stackX + stackW * 0.5, p),
      lerp(microPillY, stackY + stackH - 20, p),
      'Promise.then',
      theme.accent
    );
    drawTaskPill(
      macroX + macroW * 0.5,
      macroPillY,
      formatLabel('定时器（等待）', 'Timer (wait)', labels),
      theme.text3
    );
  } else {
    const p = easeInOut((t - 0.75) / 0.25);
    drawTaskPill(
      lerp(macroX + macroW * 0.5, stackX + stackW * 0.5, p),
      lerp(macroPillY, stackY + stackH - 20, p),
      'setTimeout',
      theme.accent
    );
  }
};
