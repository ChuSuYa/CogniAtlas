import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, X } from 'lucide-react';
import type { Card } from '../content/schema';
import { t as getT } from '../app/i18n';
import { useAppStore } from '../app/store';
import { resolveReadableAccent, type LabelMode } from '../motion/kit';
import { resolveMotionScene } from '../motion/registry';
import { motionScheduler } from '../motion/scheduler';
import { startCardGifExport, type GifExportProgress, type GifExportTask } from '../motion/gif/exportGif';
import { soundEngine } from '../audio/SoundEngine';

interface MotionPlayerProps {
  card: Card;
  accentColor: string;
  themeMode: 'dark' | 'light';
  reducedMotion: boolean;
  seekRequest?: { t: number; seq: number } | null;
  onActivePhaseChange?: (phaseId: string) => void;
  stageHeight?: string;
  hideExport?: boolean;
  hideTitle?: boolean;
  compact?: boolean;
}

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function findPhaseIdAt(card: Card, t: number): string {
  const norm = ((t % 1) + 1) % 1;
  for (const p of card.motion.phases) {
    if (norm >= p.start && norm < p.end) return p.id;
  }
  return card.motion.phases[card.motion.phases.length - 1]?.id ?? '';
}

/**
 * Interactive Theater Motion Player:
 * - Priority 60fps canvas synced strictly to global locale ('zh' in Chinese mode / 'en' in English mode)
 * - Play/Pause, 0.5x/1x/1.5x speed, tabular timecode, phase-snapping timeline, Web Worker GIF export
 */
export function MotionPlayer({
  card,
  accentColor,
  themeMode,
  reducedMotion,
  seekRequest,
  onActivePhaseChange,
  stageHeight = '58vh',
  hideExport = false,
  hideTitle = false,
  compact = false,
}: MotionPlayerProps) {
  const locale = useAppStore((s) => s.locale);
  const dict = getT(locale);
  const labels: LabelMode = locale === 'en' ? 'en' : 'zh';
  const readableAccent = resolveReadableAccent(accentColor, themeMode);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const [playing, setPlaying] = useState(!reducedMotion);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [currentT, setCurrentT] = useState(0);
  const [exportProgress, setExportProgress] = useState<GifExportProgress | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);

  const exportTaskRef = useRef<GifExportTask | null>(null);
  const lastPhaseRef = useRef<string>('');
  const scrubbingRef = useRef(false);
  const scrubVelRef = useRef(0);
  const lastScrubXRef = useRef(0);
  const lastScrubMsRef = useRef(0);
  const snapRafRef = useRef(0);
  const currentTRef = useRef(0);
  const wasPlayingBeforeScrubRef = useRef(false);

  const handleId = `theater:${card.id}`;

  const handleTimeSync = useCallback(
    (nextT: number, fromUser = false) => {
      currentTRef.current = nextT;
      setCurrentT(nextT);
      const pid = findPhaseIdAt(card, nextT);
      if (pid !== lastPhaseRef.current) {
        if (lastPhaseRef.current !== '' || fromUser) {
          soundEngine.playPhaseTick();
        }
        lastPhaseRef.current = pid;
        onActivePhaseChange?.(pid);
      }
    },
    [card, onActivePhaseChange]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const scene = resolveMotionScene(card.motion.kind, card.motion.scene);
    if (!canvas || !scene) return;

    lastPhaseRef.current = '';
    currentTRef.current = 0;
    setCurrentT(0);
    setPlaying(!reducedMotion);

    motionScheduler.register({
      id: handleId,
      canvas,
      scene,
      accentColor,
      themeMode,
      labels,
      durationSec: card.motion.durationSec,
      params: card.motion.params,
      hideTitle,
      priority: true,
      wantsPlay: !reducedMotion,
      speed,
      t: 0,
      onTimeUpdate: (t) => handleTimeSync(t, false),
    });

    const initialPhase = findPhaseIdAt(card, 0);
    lastPhaseRef.current = initialPhase;
    onActivePhaseChange?.(initialPhase);

    return () => {
      cancelAnimationFrame(snapRafRef.current);
      exportTaskRef.current?.cancel();
      motionScheduler.unregister(handleId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  useEffect(() => {
    motionScheduler.update(handleId, {
      themeMode,
      accentColor,
      labels,
      hideTitle,
      speed,
      wantsPlay: playing && !scrubbingRef.current,
    });
  }, [accentColor, handleId, hideTitle, labels, playing, speed, themeMode]);

  useEffect(() => {
    if (!seekRequest) return;
    cancelAnimationFrame(snapRafRef.current);
    const targetT = Math.max(0, Math.min(0.999, seekRequest.t));
    motionScheduler.update(handleId, { t: targetT });
    handleTimeSync(targetT, true);
  }, [handleId, handleTimeSync, seekRequest]);

  useEffect(() => {
    if (compact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON')) return;
      e.preventDefault();
      setPlaying((p) => !p);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compact]);

  const ratioFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(0.999, (clientX - rect.left) / rect.width));
  };

  const handleScrubDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(snapRafRef.current);
    scrubbingRef.current = true;
    wasPlayingBeforeScrubRef.current = playing;
    setPlaying(false);
    scrubVelRef.current = 0;
    lastScrubXRef.current = e.clientX;
    lastScrubMsRef.current = performance.now();

    const r = ratioFromClientX(e.clientX);
    motionScheduler.update(handleId, { wantsPlay: false, t: r });
    handleTimeSync(r, true);
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    const now = performance.now();
    const dt = Math.max(4, now - lastScrubMsRef.current);
    const rect = trackRef.current?.getBoundingClientRect();
    const width = Math.max(1, rect?.width ?? 1);
    const deltaRatio = (e.clientX - lastScrubXRef.current) / width;
    scrubVelRef.current = deltaRatio / (dt / 1000);
    lastScrubXRef.current = e.clientX;
    lastScrubMsRef.current = now;

    const r = ratioFromClientX(e.clientX);
    motionScheduler.update(handleId, { wantsPlay: false, t: r });
    handleTimeSync(r, true);
  };

  const handleScrubUp = () => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;

    const projected = Math.max(
      0,
      Math.min(0.999, currentTRef.current + scrubVelRef.current * 0.14)
    );
    const boundaries = card.motion.phases.map((p) => p.start);
    let nearest = boundaries[0] ?? 0;
    let bestDist = Infinity;
    for (const b of boundaries) {
      const d = Math.abs(projected - b);
      if (d < bestDist) {
        bestDist = d;
        nearest = b;
      }
    }

    if (reducedMotion) {
      motionScheduler.update(handleId, { t: nearest });
      handleTimeSync(nearest, true);
      if (wasPlayingBeforeScrubRef.current) setPlaying(true);
      return;
    }

    const startT = currentTRef.current;
    const startMs = performance.now();
    const snapDuration = 260;

    const animateSnap = (now: number) => {
      const p = Math.min(1, (now - startMs) / snapDuration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = startT + (nearest - startT) * eased;
      motionScheduler.update(handleId, { wantsPlay: false, t: val });
      handleTimeSync(val, true);
      if (p < 1) {
        snapRafRef.current = requestAnimationFrame(animateSnap);
      } else if (wasPlayingBeforeScrubRef.current) {
        setPlaying(true);
      }
    };
    snapRafRef.current = requestAnimationFrame(animateSnap);
  };

  const handleStartGifExport = () => {
    if (exportProgress) return;
    soundEngine.playClick(3);
    setExportStatusMsg(null);
    setExportProgress({
      frame: 0,
      total: Math.round(card.motion.durationSec * 15),
      percent: 0,
      estimatedBytes: 0,
    });

    const task = startCardGifExport(card, {
      themeMode,
      accentColor,
      labels,
      locale,
      onProgress: (p) => setExportProgress(p),
    });
    exportTaskRef.current = task;

    void task.promise
      .then((res) => {
        exportTaskRef.current = null;
        setExportProgress(null);
        if (res.cancelled) {
          setExportStatusMsg(dict.player.exportCancelled);
        } else if (res.saved) {
          const kb = Math.round((res.bytes ?? 0) / 1024);
          setExportStatusMsg(dict.player.exportDone(kb));
        }
        setTimeout(() => setExportStatusMsg(null), 3200);
      })
      .catch((err) => {
        exportTaskRef.current = null;
        setExportProgress(null);
        console.error('[MotionPlayer] GIF export failed:', err);
        setExportStatusMsg(dict.player.exportFailed);
        setTimeout(() => setExportStatusMsg(null), 3200);
      });
  };

  const handleCancelExport = () => {
    exportTaskRef.current?.cancel();
    exportTaskRef.current = null;
    setExportProgress(null);
  };

  const activePhase =
    card.motion.phases.find((p) => currentT >= p.start && currentT < p.end) ??
    card.motion.phases[card.motion.phases.length - 1];

  const elapsedSec = currentT * card.motion.durationSec;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Motion Stage Canvas */}
      <div
        onClick={() => setPlaying((p) => !p)}
        data-cursor={playing ? dict.cursor.pause : dict.cursor.play}
        style={{
          position: 'relative',
          width: '100%',
          height: stageHeight,
          minHeight: compact ? 220 : 300,
          maxHeight: compact ? 340 : 540,
          borderRadius: 'var(--radius-panel)',
          border: `1px solid color-mix(in srgb, ${readableAccent} 34%, var(--line))`,
          backgroundColor: themeMode === 'dark' ? '#07080B' : '#F7F5EF',
          overflow: 'hidden',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
          }}
        />
      </div>

      {/* Controls Bar */}
      <div
        className="panel-surface"
        style={{
          padding: compact ? '10px 14px' : '12px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {/* Scrubbing Timeline */}
        <div
          ref={trackRef}
          role="slider"
          aria-label={dict.player.timelineAria}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(currentT * 100)}
          tabIndex={0}
          data-cursor={dict.cursor.drag}
          onPointerDown={handleScrubDown}
          onPointerMove={handleScrubMove}
          onPointerUp={handleScrubUp}
          onPointerCancel={handleScrubUp}
          style={{
            position: 'relative',
            height: 28,
            display: 'flex',
            alignItems: 'center',
            touchAction: 'none',
          }}
        >
          <div style={{ position: 'absolute', left: 0, right: 0, height: 1, background: 'var(--line-strong)' }} />

          {activePhase && (
            <div
              style={{
                position: 'absolute',
                left: `${activePhase.start * 100}%`,
                width: `${(activePhase.end - activePhase.start) * 100}%`,
                height: 2,
                backgroundColor: readableAccent,
                opacity: 0.45,
              }}
            />
          )}

          <div
            style={{
              position: 'absolute',
              left: 0,
              width: `${currentT * 100}%`,
              height: 1.5,
              backgroundColor: readableAccent,
            }}
          />

          {card.motion.phases.map((p) => {
            const isCur = activePhase?.id === p.id;
            return (
              <div
                key={p.id}
                title={locale === 'en' ? p.labelEn : p.labelZh}
                style={{
                  position: 'absolute',
                  left: `${p.start * 100}%`,
                  top: '50%',
                  width: 1,
                  height: isCur ? 14 : 9,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: isCur ? readableAccent : 'var(--text-3)',
                }}
              />
            );
          })}

          <div
            style={{
              position: 'absolute',
              left: `${currentT * 100}%`,
              top: '50%',
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: readableAccent,
              transform: 'translate(-50%, -50%)',
              boxShadow: themeMode === 'dark' ? `0 0 10px ${readableAccent}` : 'none',
            }}
          />
        </div>

        {/* Bottom Controls Row */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          {/* Left: Play/Pause + Speed + Timecode + Active Phase */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playClick(1);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? dict.player.pauseAria : dict.player.playAria}
              style={{ height: 28, padding: '0 12px', gap: 6 }}
            >
              {playing ? <Pause size={13} strokeWidth={1.6} /> : <Play size={13} strokeWidth={1.6} />}
              <span style={{ fontSize: 12 }}>{playing ? dict.player.pause : dict.player.play}</span>
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              {([0.5, 1, 1.5] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className="t-mono"
                  style={{
                    fontSize: 11.5,
                    padding: '3px 7px',
                    borderRadius: 'var(--radius-panel)',
                    color: speed === sp ? readableAccent : 'var(--text-3)',
                    backgroundColor: speed === sp ? 'var(--surface-hover)' : 'transparent',
                  }}
                >
                  {sp}×
                </button>
              ))}
            </div>

            <span className="t-mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
              {formatTimecode(elapsedSec)} / {formatTimecode(card.motion.durationSec)}
            </span>

            {!compact && activePhase && (
              <span
                className="t-meta"
                style={{
                  color: readableAccent,
                  paddingLeft: 10,
                  borderLeft: '1px solid var(--line)',
                }}
              >
                {locale === 'en' ? activePhase.labelEn : activePhase.labelZh}
              </span>
            )}
          </div>

          {/* Right: Export GIF */}
          {!hideExport && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {exportProgress ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    height: 28,
                    padding: '0 10px',
                    borderRadius: 'var(--radius-pill)',
                    border: `1px solid color-mix(in srgb, ${readableAccent} 55%, transparent)`,
                    backgroundColor: 'var(--surface-hover)',
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                    <circle
                      cx="9"
                      cy="9"
                      r="7"
                      fill="none"
                      stroke="var(--line-strong)"
                      strokeWidth="1.6"
                    />
                    <circle
                      cx="9"
                      cy="9"
                      r="7"
                      fill="none"
                      stroke={readableAccent}
                      strokeWidth="1.8"
                      strokeDasharray={44}
                      strokeDashoffset={44 - (44 * exportProgress.percent) / 100}
                      transform="rotate(-90 9 9)"
                    />
                  </svg>
                  <span className="t-mono" style={{ fontSize: 11.5, color: 'var(--text-1)' }}>
                    {exportProgress.percent}%
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    title={dict.player.cancelExport}
                    aria-label={dict.player.cancelExportAria}
                    style={{ color: 'var(--text-2)', display: 'grid', placeItems: 'center' }}
                  >
                    <X size={13} strokeWidth={1.6} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="pill-btn"
                  data-magnetic=""
                  onClick={handleStartGifExport}
                  style={{ height: 28, padding: '0 12px', gap: 6, fontSize: 12 }}
                >
                  <Download size={13} strokeWidth={1.6} />
                  <span>{exportStatusMsg ?? dict.player.exportGif}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
