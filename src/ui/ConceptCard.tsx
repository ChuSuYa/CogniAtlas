import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Card } from '../content/schema';
import { getCardIntuition, getCardTitle, t as getT } from '../app/i18n';
import { useAppStore, type FlipRect, type ThemeMode } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { resolveMotionScene } from '../motion/registry';
import { motionScheduler } from '../motion/scheduler';
import { soundEngine } from '../audio/SoundEngine';

interface ConceptCardProps {
  card: Card;
  indexNumber: string;
  topicLabel?: string;
  accentColor: string;
  themeMode: ThemeMode;
  reducedMotion: boolean;
  staggerIndex: number;
  onOpen: (card: Card, flipRect: FlipRect | null) => void;
}

/**
 * Editorial Concept Card:
 * - 16:10 motion stage at top (cached still frame at t=0.35 when idle; plays smoothly on hover)
 * - Unified Google Translate standard sans-serif typography, pure single-language zh/en
 */
export function ConceptCard({
  card,
  indexNumber,
  topicLabel,
  accentColor,
  themeMode,
  reducedMotion,
  staggerIndex,
  onOpen,
}: ConceptCardProps) {
  const locale = useAppStore((s) => s.locale);
  const dict = getT(locale);
  const cardRef = useRef<HTMLButtonElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [hovered, setHovered] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const readableAccent = resolveReadableAccent(accentColor, themeMode);
  const canvasLabelMode = locale === 'en' ? 'en' : 'zh';

  const handleId = `card:${card.id}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    const scene = resolveMotionScene(card.motion.kind, card.motion.scene);
    if (!canvas || !scene) return;

    motionScheduler.register({
      id: handleId,
      canvas,
      scene,
      accentColor,
      themeMode,
      labels: canvasLabelMode,
      durationSec: card.motion.durationSec,
      params: card.motion.params,
      priority: false,
      wantsPlay: false,
      speed: 1,
      t: 0.35,
    });

    return () => {
      motionScheduler.unregister(handleId);
    };
  }, [
    accentColor,
    canvasLabelMode,
    card.id,
    card.motion.durationSec,
    card.motion.kind,
    card.motion.params,
    card.motion.scene,
    handleId,
    themeMode,
  ]);

  useEffect(() => {
    motionScheduler.update(handleId, {
      themeMode,
      accentColor,
      labels: canvasLabelMode,
      wantsPlay: hovered && !reducedMotion,
      t: hovered ? undefined : 0.35,
    });
  }, [accentColor, canvasLabelMode, handleId, hovered, reducedMotion, themeMode]);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const ry = (nx - 0.5) * 12;
    const rx = -(ny - 0.5) * 12;
    setTilt({ rx, ry, gx: nx * 100, gy: ny * 100 });
  };

  const handleLeave = () => {
    setHovered(false);
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const handleClick = () => {
    soundEngine.playClick(2);
    const rect = stageWrapRef.current?.getBoundingClientRect();
    onOpen(
      card,
      rect
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : null
    );
  };

  return (
    <button
      ref={cardRef}
      type="button"
      className="card-enter"
      data-cursor={dict.cursor.view}
      onClick={handleClick}
      onMouseEnter={() => {
        setHovered(true);
        soundEngine.playHover(staggerIndex);
      }}
      onPointerMove={handlePointerMove}
      onMouseLeave={handleLeave}
      style={{
        animationDelay: `${Math.min(staggerIndex, 14) * 40}ms`,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        textAlign: 'left',
        width: '100%',
        backgroundColor: 'var(--surface-panel)',
        borderRadius: 'var(--radius-panel)',
        border: `1px solid ${hovered ? `color-mix(in srgb, ${readableAccent} 50%, transparent)` : 'var(--line)'}`,
        overflow: 'hidden',
        transform:
          hovered && !reducedMotion
            ? `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-2px)`
            : 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0)',
        transition:
          'transform 420ms var(--ease-main), border-color 320ms var(--ease-main)',
        willChange: 'transform',
      }}
    >
      {/* Pointer-following radial light sheen */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, color-mix(in srgb, ${readableAccent} 11%, transparent), transparent 68%)`,
          transition: 'opacity 320ms ease',
          zIndex: 2,
        }}
      />

      {/* 16:10 Motion Stage */}
      <div
        ref={stageWrapRef}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 10',
          borderBottom: '1px solid var(--line)',
          overflow: 'hidden',
          backgroundColor: themeMode === 'dark' ? '#07080B' : '#F7F5EF',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            filter: hovered ? 'brightness(1)' : 'brightness(0.86)',
            transition: 'filter 360ms var(--ease-main)',
          }}
        />
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 24,
            height: 24,
            display: 'grid',
            placeItems: 'center',
            borderRadius: 'var(--radius-panel)',
            border: `1px solid color-mix(in srgb, ${readableAccent} 45%, transparent)`,
            backgroundColor: 'var(--surface-panel)',
            color: readableAccent,
            opacity: hovered ? 1 : 0,
            transform: hovered ? 'translate(0, 0)' : 'translate(-4px, 4px)',
            transition: 'opacity 260ms var(--ease-main), transform 260ms var(--ease-main)',
            zIndex: 3,
          }}
        >
          <ArrowUpRight size={14} strokeWidth={1.6} />
        </span>
      </div>

      {/* Editorial Body (Strict Single-Language Display) */}
      <div
        style={{
          padding: '16px 18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          position: 'relative',
          zIndex: 3,
        }}
      >
        {/* Meta Row: Index · Difficulty · Topic */}
        <div
          className="t-meta"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {indexNumber} · {dict.difficulty[card.difficulty]}
            {topicLabel ? ` · ${topicLabel}` : ''}
          </span>
        </div>

        {/* Pure Single-Language Concept Title */}
        <h3
          style={{
            margin: '2px 0 0',
            fontSize: 19,
            fontWeight: 600,
            lineHeight: 1.32,
            color: 'var(--text-1)',
          }}
        >
          {getCardTitle(card, locale)}
        </h3>

        {/* One-Sentence Intuition */}
        <p
          style={{
            margin: '2px 0 0',
            fontSize: 13.5,
            lineHeight: 1.62,
            color: 'var(--text-2)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {getCardIntuition(card, locale)}
        </p>
      </div>
    </button>
  );
}
