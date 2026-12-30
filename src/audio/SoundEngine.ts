/**
 * Procedural Web Audio synthesizer — zero audio asset files (Section 4.9).
 * AudioContext is lazily created only after the user explicitly turns sound on.
 */

// Two-octave C major pentatonic frequencies for the 20 domains
const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  293.66, 329.63, 392.0, 440.0, 523.25,
  587.33, 659.25, 783.99, 880.0, 1046.5,
];

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastHoverAt = 0;
  private lastTickAt = 0;
  private lastCollisionAt = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Hover sound: sine + triangle, 60ms, domain pentatonic note, -32dB
   */
  playHover(domainIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 55) return;
    this.lastHoverAt = nowMs;

    const now = ctx.currentTime;
    const freq = PENTATONIC_HZ[((domainIndex % PENTATONIC_HZ.length) + PENTATONIC_HZ.length) % PENTATONIC_HZ.length];
    const peakGain = dbToGain(-32);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peakGain, now + 0.008);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    master.connect(ctx.destination);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(freq, now);

    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.setValueAtTime(freq * 2, now);

    const triGain = ctx.createGain();
    triGain.gain.value = 0.25;

    sine.connect(master);
    tri.connect(triGain);
    triGain.connect(master);

    sine.start(now);
    tri.start(now);
    sine.stop(now + 0.065);
    tri.stop(now + 0.065);
  }

  /**
   * Click sound: two harmonics overlaid, 120ms
   */
  playClick(domainIndex = 2): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = PENTATONIC_HZ[domainIndex % 10];
    const peakGain = dbToGain(-26);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peakGain, now + 0.006);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    master.connect(ctx.destination);

    const h1 = ctx.createOscillator();
    h1.type = 'sine';
    h1.frequency.setValueAtTime(base, now);
    h1.frequency.exponentialRampToValueAtTime(base * 1.015, now + 0.12);

    const h2 = ctx.createOscillator();
    h2.type = 'sine';
    h2.frequency.setValueAtTime(base * 1.5, now);

    const h2Gain = ctx.createGain();
    h2Gain.gain.value = 0.45;

    h1.connect(master);
    h2.connect(h2Gain);
    h2Gain.connect(master);

    h1.start(now);
    h2.start(now);
    h1.stop(now + 0.125);
    h2.stop(now + 0.125);
  }

  /**
   * Enter domain sound: filtered noise sweep (900ms) + 55Hz sub-bass, -24dB
   */
  playEnterDomain(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.9;
    const masterGainVal = dbToGain(-24);

    // Filtered noise sweep
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.38);
    filter.frequency.exponentialRampToValueAtTime(280, now + duration);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(masterGainVal * 0.7, now + 0.25);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    // 55Hz sub-bass bed
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(55, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(masterGainVal * 0.9, now + 0.16);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    sub.connect(subGain);
    subGain.connect(ctx.destination);

    noise.start(now);
    sub.start(now);
    noise.stop(now + duration + 0.02);
    sub.stop(now + duration + 0.02);
  }

  /**
   * Motion phase boundary tick: crisp 15ms click
   */
  playPhaseTick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickAt < 80) return;
    this.lastTickAt = nowMs;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(dbToGain(-28), now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1850, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.015);
    osc.connect(gain);

    osc.start(now);
    osc.stop(now + 0.018);
  }

  /**
   * Zero-G crystal collision clink: dual pentatonic crystalline harmonics scaled by impact speed
   */
  playCollision(indexA = 0, indexB = 3, intensity = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCollisionAt < 75) return;
    this.lastCollisionAt = nowMs;

    const now = ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));
    const freqA = PENTATONIC_HZ[((indexA % 10) + 10) % 10] * 1.5;
    const freqB = PENTATONIC_HZ[((indexB % 10) + 10) % 10] * 2.0;
    const peakGain = dbToGain(-30 + clamped * 6);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peakGain, now + 0.004);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    master.connect(ctx.destination);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(freqA, now);
    oscA.frequency.exponentialRampToValueAtTime(freqA * 0.985, now + 0.15);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freqB, now);

    const bGain = ctx.createGain();
    bGain.gain.value = 0.28;

    oscA.connect(master);
    oscB.connect(bGain);
    bGain.connect(master);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.17);
    oscB.stop(now + 0.17);
  }
}

export const soundEngine = new SoundEngine();
