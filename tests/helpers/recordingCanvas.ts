/**
 * Recording mock CanvasRenderingContext2D for automated motion verification (Section 13.1):
 * - Records every drawing command & numeric argument
 * - Flags any NaN or Infinity coordinate immediately
 * - Produces a canonical deterministic signature to verify:
 *   1) t = 0 and t = 1 produce identical draw-call sequences
 *   2) All 60 cards produce mutually distinct draw-call sequences
 */

export interface RecordedCall {
  op: string;
  args: Array<number | string | boolean>;
}

export class RecordingContext {
  public readonly calls: RecordedCall[] = [];
  public readonly invalidNumbers: Array<{ op: string; argIndex: number; value: number }> = [];

  public fillStyle: string | CanvasGradient | CanvasPattern = '#000000';
  public strokeStyle: string | CanvasGradient | CanvasPattern = '#000000';
  public lineWidth = 1;
  public lineCap: CanvasLineCap = 'butt';
  public lineJoin: CanvasLineJoin = 'miter';
  public globalAlpha = 1;
  public font = '12px sans-serif';
  public textAlign: CanvasTextAlign = 'start';
  public textBaseline: CanvasTextBaseline = 'alphabetic';
  public shadowColor = 'transparent';
  public shadowBlur = 0;
  public shadowOffsetX = 0;
  public shadowOffsetY = 0;
  public globalCompositeOperation: GlobalCompositeOperation = 'source-over';

  private record(op: string, args: Array<number | string | boolean>): void {
    const normalized: Array<number | string | boolean> = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (typeof a === 'number') {
        if (!Number.isFinite(a)) {
          this.invalidNumbers.push({ op, argIndex: i, value: a });
        }
        // Quantize to 2 decimal places so tiny float epsilons never cause false diffs
        normalized.push(Math.round(a * 100) / 100);
      } else {
        normalized.push(a);
      }
    }
    this.calls.push({ op, args: normalized });
  }

  public save(): void {
    this.record('save', []);
  }
  public restore(): void {
    this.record('restore', []);
  }
  public translate(x: number, y: number): void {
    this.record('translate', [x, y]);
  }
  public rotate(angle: number): void {
    this.record('rotate', [angle]);
  }
  public scale(x: number, y: number): void {
    this.record('scale', [x, y]);
  }
  public setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.record('setTransform', [a, b, c, d, e, f]);
  }
  public setLineDash(segments: number[]): void {
    this.record('setLineDash', segments);
  }
  public clearRect(x: number, y: number, w: number, h: number): void {
    this.record('clearRect', [x, y, w, h]);
  }
  public fillRect(x: number, y: number, w: number, h: number): void {
    this.record('fillRect', [x, y, w, h, String(this.fillStyle)]);
  }
  public strokeRect(x: number, y: number, w: number, h: number): void {
    this.record('strokeRect', [x, y, w, h, String(this.strokeStyle), this.lineWidth]);
  }
  public beginPath(): void {
    this.record('beginPath', []);
  }
  public closePath(): void {
    this.record('closePath', []);
  }
  public moveTo(x: number, y: number): void {
    this.record('moveTo', [x, y]);
  }
  public lineTo(x: number, y: number): void {
    this.record('lineTo', [x, y]);
  }
  public bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void {
    this.record('bezierCurveTo', [cp1x, cp1y, cp2x, cp2y, x, y]);
  }
  public quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    this.record('quadraticCurveTo', [cpx, cpy, x, y]);
  }
  public arc(
    x: number,
    y: number,
    r: number,
    start: number,
    end: number,
    ccw = false
  ): void {
    this.record('arc', [x, y, r, start, end, ccw]);
  }
  public ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    start: number,
    end: number,
    ccw = false
  ): void {
    this.record('ellipse', [x, y, rx, ry, rot, start, end, ccw]);
  }
  public rect(x: number, y: number, w: number, h: number): void {
    this.record('rect', [x, y, w, h]);
  }
  public fill(): void {
    this.record('fill', [String(this.fillStyle), this.globalAlpha]);
  }
  public stroke(): void {
    this.record('stroke', [String(this.strokeStyle), this.lineWidth, this.globalAlpha]);
  }
  public clip(): void {
    this.record('clip', []);
  }
  public fillText(text: string, x: number, y: number): void {
    this.record('fillText', [text, x, y, String(this.fillStyle)]);
  }
  public strokeText(text: string, x: number, y: number): void {
    this.record('strokeText', [text, x, y, String(this.strokeStyle)]);
  }
  public measureText(text: string): { width: number } {
    return { width: text.length * 7 };
  }
  public createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient {
    this.record('createLinearGradient', [x0, y0, x1, y1]);
    return {
      addColorStop: () => {},
    } as unknown as CanvasGradient;
  }
  public createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number
  ): CanvasGradient {
    this.record('createRadialGradient', [x0, y0, r0, x1, y1, r1]);
    return {
      addColorStop: () => {},
    } as unknown as CanvasGradient;
  }

  public signature(): string {
    return this.calls.map((c) => `${c.op}(${c.args.join(',')})`).join(';');
  }

  public asCanvas2D(): CanvasRenderingContext2D {
    return this as unknown as CanvasRenderingContext2D;
  }
}
