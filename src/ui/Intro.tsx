import { useEffect, useRef, useState } from 'react';
import { t as getT } from '../app/i18n';
import { useAppStore } from '../app/store';

interface IntroProps {
  onProgress: (gather: number, disperse: number, done: boolean) => void;
  onPrecompileStage: () => void;
  onEnsureContentLoaded: () => Promise<void>;
  onComplete: () => void;
  reducedMotion: boolean;
}

type IntroPhaseKey = 'fonts' | 'shaders' | 'packs' | 'entering';

/**
 * 2.2s Particle Wordmark Intro driven by real loading milestones:
 * 1. Font loading (document.fonts.ready)
 * 2. WebGL shader precompilation
 * 3. Knowledge packs parsing
 */
export function Intro({
  onProgress,
  onPrecompileStage,
  onEnsureContentLoaded,
  onComplete,
  reducedMotion,
}: IntroProps) {
  const locale = useAppStore((s) => s.locale);
  const dict = getT(locale);

  const [displayPct, setDisplayPct] = useState(0);
  const [phaseKey, setPhaseKey] = useState<IntroPhaseKey>('fonts');
  const [fadingOut, setFadingOut] = useState(false);
  const skippedRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    let taskPct = 0;
    let readyAtMs: number | null = null;
    const startMs = performance.now();

    const finishNow = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      cancelAnimationFrame(rafId);
      onProgress(1, 1, true);
      setFadingOut(true);
      onComplete();
    };

    const handleSkip = () => {
      if (skippedRef.current) return;
      skippedRef.current = true;
      finishNow();
    };

    void (async () => {
      try {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }
      } catch {
        // ignore font API edge cases
      }
      if (skippedRef.current) return;
      taskPct = 35;
      setPhaseKey('shaders');

      await new Promise((r) => setTimeout(r, 40));
      if (skippedRef.current) return;
      onPrecompileStage();
      taskPct = 70;
      setPhaseKey('packs');

      await onEnsureContentLoaded();
      if (skippedRef.current) return;
      taskPct = 100;
      setPhaseKey('entering');
      readyAtMs = performance.now();
    })();

    const tick = (nowMs: number) => {
      if (completedRef.current) return;
      const elapsed = nowMs - startMs;

      if (reducedMotion) {
        if (taskPct >= 100 && elapsed > 380) {
          finishNow();
          return;
        }
        setDisplayPct(taskPct);
        onProgress(1, taskPct >= 100 ? 0.5 : 0, false);
        rafId = requestAnimationFrame(tick);
        return;
      }

      const timePct = Math.min(100, (elapsed / 1350) * 100);
      const shown = Math.round(Math.min(taskPct, timePct));
      setDisplayPct(shown);

      const gather = Math.min(1, elapsed / 1250);
      let disperse = 0;

      if (readyAtMs !== null && elapsed >= 1350) {
        const disperseStart = Math.max(readyAtMs, startMs + 1350);
        disperse = Math.min(1, Math.max(0, (nowMs - disperseStart) / 850));
        if (disperse > 0.15) {
          setFadingOut(true);
        }
        if (disperse >= 1) {
          finishNow();
          return;
        }
      }

      onProgress(gather, disperse, false);
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('keydown', handleSkip);
    window.addEventListener('pointerdown', handleSkip);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleSkip);
      window.removeEventListener('pointerdown', handleSkip);
    };
  }, [onComplete, onEnsureContentLoaded, onPrecompileStage, onProgress, reducedMotion]);

  const formattedPct = String(Math.min(100, Math.max(0, displayPct))).padStart(3, '0');

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-intro)',
        pointerEvents: fadingOut ? 'none' : 'auto',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 64,
        opacity: fadingOut ? 0 : 1,
        transition: 'opacity 520ms var(--ease-main)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div
          className="t-mono"
          style={{
            fontSize: 28,
            fontWeight: 300,
            letterSpacing: '0.16em',
            color: 'var(--text-1)',
          }}
        >
          {formattedPct}
        </div>
        <div
          style={{
            width: 180,
            height: 1,
            background: 'var(--line)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${displayPct}%`,
              background: 'var(--text-1)',
              transition: 'width 120ms linear',
            }}
          />
        </div>
        <div className="t-meta" style={{ fontSize: 11 }}>
          {dict.intro[phaseKey]} · {dict.intro.skipHint}
        </div>
      </div>
    </div>
  );
}
