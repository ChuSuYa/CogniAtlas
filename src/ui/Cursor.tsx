import { useEffect, useRef } from 'react';

interface CursorProps {
  enabled: boolean;
  reducedMotion: boolean;
  externalLabel?: string | null;
  openLabel?: string;
  /** Changes on route/modal transitions so stationary pointers refresh their badge & magnetic state */
  routeKey?: string;
}

/**
 * Custom editorial cursor:
 * - 6px solid center dot + 36px hairline ring with 0.15 lerp follow
 * - Expands ring to 56px on interactive elements with unified sans-serif 10.5px label
 * - Magnetic pull on [data-magnetic] buttons within 80px radius (max 6px offset)
 * - Auto-hides on keyboard navigation; restores system cursor in text inputs
 */
export function Cursor({ enabled, reducedMotion, externalLabel, openLabel = '打开', routeKey }: CursorProps) {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const externalLabelRef = useRef<string | null>(externalLabel ?? null);
  const openLabelRef = useRef<string>(openLabel);
  const recheckRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    externalLabelRef.current = externalLabel ?? null;
  }, [externalLabel]);

  useEffect(() => {
    openLabelRef.current = openLabel;
  }, [openLabel]);

  useEffect(() => {
    if (!enabled) return;
    recheckRef.current?.();
    const id = requestAnimationFrame(() => recheckRef.current?.());
    return () => cancelAnimationFrame(id);
  }, [enabled, routeKey]);

  useEffect(() => {
    if (!enabled) {
      document.body.classList.remove('has-custom-cursor');
      return;
    }

    document.body.classList.add('has-custom-cursor');

    let rafId = 0;
    let mouseX = window.innerWidth * 0.5;
    let mouseY = window.innerHeight * 0.5;
    let ringX = mouseX;
    let ringY = mouseY;
    let visible = false;
    let inInput = false;
    let isPressed = false;
    let hoveredLabel = '';
    let isInteractive = false;
    let activeMagneticEl: HTMLElement | null = null;

    const resetMagnetic = () => {
      if (activeMagneticEl) {
        activeMagneticEl.style.transform = '';
        activeMagneticEl = null;
      }
    };

    const inspectTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) {
        inInput = false;
        isInteractive = false;
        hoveredLabel = '';
        return;
      }

      const inputEl = target.closest('input, textarea, [contenteditable="true"]');
      inInput = Boolean(inputEl);
      if (inInput) {
        isInteractive = false;
        hoveredLabel = '';
        return;
      }

      const labeledEl = target.closest<HTMLElement>('[data-cursor]');
      if (labeledEl) {
        isInteractive = true;
        hoveredLabel = labeledEl.dataset.cursor || '';
        return;
      }

      const clickable = target.closest('a, button, [role="button"], [tabindex]:not([tabindex="-1"])');
      if (clickable) {
        isInteractive = true;
        if (clickable.tagName === 'A' && clickable.getAttribute('target') === '_blank') {
          hoveredLabel = openLabelRef.current;
        } else {
          hoveredLabel = '';
        }
      } else {
        isInteractive = false;
        hoveredLabel = '';
      }
    };

    const updateMagnetic = (x: number, y: number) => {
      if (reducedMotion) {
        resetMagnetic();
        return;
      }
      const candidates = document.querySelectorAll<HTMLElement>('[data-magnetic]');
      let bestEl: HTMLElement | null = null;
      let bestDist = 80;
      let bestDx = 0;
      let bestDy = 0;

      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        const radius = Math.max(80, Math.max(rect.width, rect.height) * 0.5 + 32);
        if (dist < radius && dist < bestDist + 48) {
          bestEl = el;
          bestDist = dist;
          const strength = Math.max(0, 1 - dist / radius);
          bestDx = Math.max(-6, Math.min(6, (dx / Math.max(1, radius)) * 12 * strength));
          bestDy = Math.max(-6, Math.min(6, (dy / Math.max(1, radius)) * 12 * strength));
        }
      }

      if (activeMagneticEl && activeMagneticEl !== bestEl) {
        activeMagneticEl.style.transform = '';
      }
      activeMagneticEl = bestEl;
      if (bestEl) {
        bestEl.style.transform = `translate3d(${bestDx.toFixed(2)}px, ${bestDy.toFixed(2)}px, 0)`;
      }
    };

    const recheckAtPointer = () => {
      resetMagnetic();
      hoveredLabel = '';
      isInteractive = false;
      if (!visible) return;
      const el = document.elementFromPoint(mouseX, mouseY);
      inspectTarget(el);
      updateMagnetic(mouseX, mouseY);
    };
    recheckRef.current = recheckAtPointer;

    let pendingRecheckRaf = 0;
    const scheduleRecheck = () => {
      if (pendingRecheckRaf) cancelAnimationFrame(pendingRecheckRaf);
      pendingRecheckRaf = requestAnimationFrame(() => {
        pendingRecheckRaf = 0;
        recheckAtPointer();
      });
    };

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      visible = true;
      inspectTarget(e.target);
      updateMagnetic(mouseX, mouseY);
    };

    const onMouseDown = () => {
      isPressed = true;
    };

    const onMouseUp = () => {
      isPressed = false;
      scheduleRecheck();
    };

    const onClick = () => {
      scheduleRecheck();
    };

    const onScroll = () => {
      if (visible) scheduleRecheck();
    };

    const onMouseLeave = () => {
      visible = false;
      hoveredLabel = '';
      isInteractive = false;
      resetMagnetic();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Tab' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        visible = false;
        resetMagnetic();
      }
    };

    const tick = () => {
      const lerp = reducedMotion ? 1 : 0.15;
      ringX += (mouseX - ringX) * lerp;
      ringY += (mouseY - ringY) * lerp;

      const dot = dotRef.current;
      const ring = ringRef.current;
      const labelEl = labelRef.current;

      const effectiveLabel = externalLabelRef.current || hoveredLabel;
      const expanded = isInteractive || Boolean(effectiveLabel);
      const showCursor = visible && !inInput;

      if (dot) {
        dot.style.opacity = showCursor ? (expanded && effectiveLabel ? '0' : '1') : '0';
        dot.style.transform = `translate3d(${mouseX - 3}px, ${mouseY - 3}px, 0) scale(${isPressed ? 0.72 : 1})`;
      }

      if (ring) {
        const size = expanded ? 56 : 36;
        const half = size * 0.5;
        ring.style.opacity = showCursor ? '1' : '0';
        ring.style.width = `${size}px`;
        ring.style.height = `${size}px`;
        ring.style.transform = `translate3d(${ringX - half}px, ${ringY - half}px, 0) scale(${isPressed ? 0.9 : 1})`;
        ring.dataset.active = expanded ? 'true' : 'false';
      }

      if (labelEl) {
        labelEl.textContent = effectiveLabel;
        labelEl.style.opacity = showCursor && effectiveLabel ? '1' : '0';
      }

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('mouseup', onMouseUp, { passive: true });
    window.addEventListener('click', onClick, true);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('keydown', onKeyDown);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (pendingRecheckRaf) cancelAnimationFrame(pendingRecheckRaf);
      recheckRef.current = null;
      resetMagnetic();
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled, reducedMotion]);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={dotRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 6,
          height: 6,
          borderRadius: '50%',
          backgroundColor: 'var(--text-1)',
          pointerEvents: 'none',
          zIndex: 'var(--z-cursor)',
          opacity: 0,
          transition: 'opacity 140ms ease',
          willChange: 'transform',
        }}
      />
      <div
        ref={ringRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 36,
          height: 36,
          borderRadius: '50%',
          border: '1px solid color-mix(in srgb, var(--text-1) 46%, transparent)',
          backgroundColor: 'color-mix(in srgb, var(--bg) 28%, transparent)',
          display: 'grid',
          placeItems: 'center',
          pointerEvents: 'none',
          zIndex: 'var(--z-cursor)',
          opacity: 0,
          transition:
            'width 220ms var(--ease-main), height 220ms var(--ease-main), border-color 220ms ease, opacity 140ms ease',
          willChange: 'transform, width, height',
        }}
      >
        <span
          ref={labelRef}
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.1em',
            color: 'var(--text-1)',
            opacity: 0,
            transition: 'opacity 160ms ease',
            whiteSpace: 'nowrap',
          }}
        />
      </div>
    </>
  );
}
