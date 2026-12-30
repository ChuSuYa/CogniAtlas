import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Compass,
  LayoutGrid,
  Layers,
  Network,
  Sparkles,
} from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import {
  getNodeAncestors,
  type ConstellationStarItem,
  type ConstellationView,
} from '../content/tree';
import type { CrystalScreenProjection } from '../stage/Crystals';
import {
  getCardIntuition,
  getCardTags,
  getCardTitle,
  getNodeName,
  getNodeTagline,
  t as getT,
} from '../app/i18n';
import { useAppStore } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { SplitText } from './SplitText';
import { soundEngine } from '../audio/SoundEngine';

interface StarSeaProps {
  catalog: ContentCatalog;
  constellation: ConstellationView;
  recentCard: Card | null;
  highlightedStarIds: Set<string> | null;
  labelRefs: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  directoryOpen: boolean;
  onOpenDirectory: () => void;
  onSelectStar: (star: ConstellationStarItem) => void;
  onDiveToNode: (nodeId: string | null) => void;
  onOpenCardWall: (nodeId: string, filterNodeId?: string | null) => void;
  onResumeCard: (card: Card) => void;
  onKeyboardFocusStar: (starId: string | null) => void;
}

/**
 * Imperatively projects 3D star DOM labels via translate3d with 4-pass 2D anti-overlap relaxation
 * and safe-zone clamping clear of the top Omni-Search Dock and lower hero HUD.
 */
export function applyCrystalLabelProjections(
  projections: CrystalScreenProjection[],
  labelRefs: Map<string, HTMLButtonElement>
): void {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  const minX = 76;
  const maxX = Math.max(minX + 100, vw - 76);
  const minY = 78;
  const maxY = Math.max(minY + 120, vh - 76);
  const boxH = 40;

  const getBottomLimit = (x: number) => {
    // Only protect the bottom-left title column (< 37% width) and bottom-right mastery bar (> 76% width),
    // leaving bottom-center crystals (e.g. 04 Physics & Astronomy) clear below their mesh!
    if (x < vw * 0.37) return Math.max(minY + 100, vh - 214);
    if (x > vw * 0.76) return Math.max(minY + 100, vh - 120);
    return maxY;
  };

  const placed: Array<{
    x: number;
    y: number;
    w: number;
    priority: boolean;
    p: CrystalScreenProjection;
  }> = [];

  for (const p of projections) {
    const el = labelRefs.get(p.id);
    if (!el) continue;
    if (!p.visible) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      continue;
    }
    const measuredW = Math.max(92, el.offsetWidth || 116) + 12;
    const cx = Math.max(minX, Math.min(maxX, p.x));
    const cy = Math.max(minY, Math.min(getBottomLimit(cx), p.y));
    placed.push({
      x: cx,
      y: cy,
      w: measuredW,
      priority: p.hovered || p.highlighted || p.connected,
      p,
    });
  }

  placed.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return a.p.depth - b.p.depth;
  });

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < placed.length; i++) {
      const cur = placed[i];
      for (let j = 0; j < i; j++) {
        const prev = placed[j];
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const minW = (cur.w + prev.w) * 0.5;
        const ox = minW - Math.abs(dx);
        const oy = boxH - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          if (oy <= ox * 0.75) {
            cur.y += (dy >= 0 ? 1 : -1) * (oy + 4);
          } else {
            cur.x += (dx >= 0 ? 1 : -1) * (ox * 0.58 + 4);
          }
          cur.x = Math.max(minX, Math.min(maxX, cur.x));
          cur.y = Math.max(minY, Math.min(getBottomLimit(cur.x), cur.y));
        }
      }
    }
  }

  for (let i = 0; i < placed.length; i++) {
    const item = placed[i];
    const el = labelRefs.get(item.p.id);
    if (!el) continue;
    el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, 0)`;
    el.style.zIndex = item.p.hovered
      ? '34'
      : item.p.highlighted || item.p.connected
        ? '28'
        : String(20 - Math.min(18, i));
    const depthAlpha =
      item.p.hovered || item.p.highlighted
        ? 1
        : item.p.connected
          ? 0.96
          : item.p.dimmed
            ? 0.2
            : Math.max(0.7, Math.min(0.96, 1.16 - item.p.depth * 0.34));
    el.style.opacity = depthAlpha.toFixed(2);
    el.style.pointerEvents = item.p.dimmed ? 'none' : 'auto';
    el.dataset.hovered = item.p.hovered || item.p.highlighted ? 'true' : 'false';
  }
}

/**
 * Recursive 3D Star-Sea Knowledge Network Overlay:
 * - Depth 0: 10 Macro Disciplines interconnected by cross-disciplinary starlight filaments
 * - Depth 1..N: Click any star to fly inside its child branch/ecosystem/stack/concept constellation
 * - Top Omni-Search Dock synchronizes real-time highlights at ANY active depth
 * - One-click toggle to structured 2D Card Wall or full Recursive Miller Directory
 */
export function StarSea({
  catalog,
  constellation,
  recentCard,
  highlightedStarIds,
  labelRefs,
  directoryOpen,
  onOpenDirectory,
  onSelectStar,
  onDiveToNode,
  onOpenCardWall,
  onResumeCard,
  onKeyboardFocusStar,
}: StarSeaProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const hoveredStarId = useAppStore((s) => s.hoveredStarId);
  const focusedIndex = useAppStore((s) => s.focusedStarIndex);
  const setFocusedIndex = useAppStore((s) => s.setFocusedStarIndex);
  const searchOpen = useAppStore((s) => s.searchOpen);
  const transitioning = useAppStore((s) => s.transitioning);

  const dict = getT(locale);
  const parentNode = constellation.parentNode;
  const stars = constellation.stars;
  const currentDepth = parentNode ? parentNode.depth + 1 : 0;

  const ancestors = useMemo(
    () => getNodeAncestors(parentNode?.id ?? null, catalog.nodesById),
    [catalog.nodesById, parentNode?.id]
  );

  const [showHint, setShowHint] = useState(true);

  // Subtree concept count (global at Depth 0, branch-scoped when drilled down)
  const scopeCards = useMemo(() => {
    if (!parentNode) return catalog.cards;
    return catalog.cardsByNodeSubtree.get(parentNode.id) ?? [];
  }, [catalog.cards, catalog.cardsByNodeSubtree, parentNode]);

  useEffect(() => {
    setShowHint(true);
    const timer = setTimeout(() => setShowHint(false), 5500);
    return () => clearTimeout(timer);
  }, [parentNode?.id]);

  // Keyboard navigation across active constellation stars + Backspace to ascend one layer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchOpen || directoryOpen || transitioning !== null) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Backspace' && parentNode) {
        e.preventDefault();
        soundEngine.playClick(0);
        onDiveToNode(parentNode.parentId);
        return;
      }

      if (stars.length === 0) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = (focusedIndex + 1) % stars.length;
        const nextStar = stars[next];
        setFocusedIndex(next);
        soundEngine.playHover(next);
        onKeyboardFocusStar(nextStar?.id ?? null);
        if (nextStar) {
          labelRefs.current.get(nextStar.id)?.focus({ preventScroll: true });
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = (focusedIndex - 1 + stars.length) % stars.length;
        const nextStar = stars[next];
        setFocusedIndex(next);
        soundEngine.playHover(next);
        onKeyboardFocusStar(nextStar?.id ?? null);
        if (nextStar) {
          labelRefs.current.get(nextStar.id)?.focus({ preventScroll: true });
        }
      } else if (e.key === 'Enter' && stars[focusedIndex]) {
        const isCrystalButton = Boolean(target?.closest('[data-crystal-label="true"]'));
        if (target?.tagName === 'BUTTON' && !isCrystalButton) return;
        e.preventDefault();
        soundEngine.playClick(focusedIndex);
        onSelectStar(stars[focusedIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    directoryOpen,
    focusedIndex,
    labelRefs,
    onDiveToNode,
    onKeyboardFocusStar,
    onSelectStar,
    parentNode,
    searchOpen,
    setFocusedIndex,
    stars,
    transitioning,
  ]);

  const hoveredStar = stars.find((s) => s.id === hoveredStarId) ?? null;
  const hoveredNode =
    hoveredStar?.entityKind === 'node'
      ? (catalog.nodesById.get(hoveredStar.targetId) ?? null)
      : null;
  const hoveredCard =
    hoveredStar?.entityKind === 'card'
      ? (catalog.cardsById.get(hoveredStar.targetId) ?? null)
      : null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-labels)',
        pointerEvents: 'none',
        opacity: transitioning === 'entering-cards' ? 0 : 1,
        transition: 'opacity 360ms var(--ease-main)',
      }}
    >
      {/* Projected 3D Constellation Star DOM Labels */}
      <div aria-label={dict.starSea.constellationAria} style={{ position: 'absolute', inset: 0 }}>
        {stars.map((star, idx) => {
          const isActive = hoveredStarId === star.id;
          const isSearchHighlighted = Boolean(
            highlightedStarIds && highlightedStarIds.has(star.id)
          );
          const readableColor = resolveReadableAccent(star.color, theme);
          const isConcept = star.entityKind === 'card';
          const labelText = locale === 'en' ? star.labelEn : star.labelZh;

          return (
            <button
              key={star.id}
              ref={(el) => {
                if (el) labelRefs.current.set(star.id, el);
                else labelRefs.current.delete(star.id);
              }}
              type="button"
              data-cursor={isConcept ? dict.cursor.view : dict.cursor.dive}
              data-crystal-label="true"
              data-ui-interactive="true"
              onClick={() => {
                soundEngine.playClick(idx);
                onSelectStar(star);
              }}
              onMouseEnter={() => {
                soundEngine.playHover(idx);
                onKeyboardFocusStar(star.id);
              }}
              onMouseLeave={() => {
                onKeyboardFocusStar(null);
              }}
              onFocus={() => {
                setFocusedIndex(idx);
                onKeyboardFocusStar(star.id);
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                opacity: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '4px 10px',
                borderRadius: 'var(--radius-panel)',
                transition: 'opacity 180ms ease, color 180ms ease',
                willChange: 'transform, opacity',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: isActive || isSearchHighlighted ? 14 : 13,
                  fontWeight: isActive || isSearchHighlighted ? 600 : 500,
                  color:
                    isActive || isSearchHighlighted ? readableColor : 'var(--text-1)',
                  whiteSpace: 'nowrap',
                  textShadow:
                    theme === 'light'
                      ? '0 1px 8px rgba(242,239,231,0.92)'
                      : '0 1px 10px rgba(0,0,0,0.72)',
                }}
              >
                <span>{labelText}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Top-Left: Recursive Navigation Controls & Directory Launcher (completely unobstructed Star Sea sky!) */}
      <div
        style={{
          position: 'fixed',
          top: 'calc(var(--titlebar-h) + 18px)',
          left: 'var(--page-margin)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 8,
          pointerEvents: searchOpen ? 'none' : 'auto',
          opacity: searchOpen ? 0.25 : 1,
          transition: 'opacity 180ms ease',
          zIndex: 35,
        }}
      >
        {parentNode ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="pill-btn is-active"
              data-magnetic=""
              data-ui-interactive="true"
              onClick={() => {
                soundEngine.playClick(0);
                onDiveToNode(parentNode.parentId);
              }}
              style={{ height: 34, padding: '0 14px', gap: 7 }}
            >
              <ArrowLeft size={13.5} strokeWidth={1.7} />
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>{dict.starSea.backParentBtn}</span>
            </button>

            <button
              type="button"
              className="pill-btn"
              data-magnetic=""
              data-ui-interactive="true"
              onClick={() => {
                soundEngine.playClick(2);
                onOpenCardWall(parentNode.id, null);
              }}
              style={{ height: 34, padding: '0 14px', gap: 7 }}
            >
              <LayoutGrid size={13.5} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>
                {dict.starSea.openCardWallBtn} ({scopeCards.length})
              </span>
            </button>
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`pill-btn ${!parentNode ? 'is-active' : ''}`}
            data-magnetic=""
            data-cursor={dict.cursor.open}
            data-ui-interactive="true"
            onClick={() => {
              soundEngine.playClick(2);
              onOpenDirectory();
            }}
            style={{ height: 34, padding: '0 14px', gap: 7 }}
          >
            <Layers size={13.5} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 12.5, fontWeight: 500 }}>{dict.starSea.atlasIndexBtn}</span>
          </button>

          {parentNode && parentNode.depth > 0 && (
            <button
              type="button"
              className="pill-btn"
              data-ui-interactive="true"
              onClick={() => {
                soundEngine.playClick(0);
                onDiveToNode(null);
              }}
              style={{ height: 34, padding: '0 12px', gap: 6 }}
            >
              <Compass size={13} strokeWidth={1.7} />
              <span style={{ fontSize: 12 }}>{dict.starSea.backRootBtn}</span>
            </button>
          )}
        </div>

        {!parentNode && recentCard && (
          <button
            type="button"
            className="pill-btn"
            data-magnetic=""
            data-cursor={dict.cursor.view}
            data-ui-interactive="true"
            onClick={() => {
              soundEngine.playClick(1);
              onResumeCard(recentCard);
            }}
            style={{ height: 32, padding: '0 13px', gap: 8 }}
          >
            <span className="t-meta" style={{ color: 'var(--accent)', fontSize: 10.5 }}>
              {dict.starSea.resumeLearning}
            </span>
            <span style={{ color: 'var(--text-1)', fontSize: 12.5, fontWeight: 500 }}>
              {getCardTitle(recentCard, locale)}
            </span>
            <ArrowRight size={12} strokeWidth={1.6} style={{ color: 'var(--text-2)' }} />
          </button>
        )}
      </div>

      {/* Top-Right Hover Inspector (Branch/Stack OR Fine-Grained Concept Card) */}
      {hoveredStar && (() => {
        const previewAccent = resolveReadableAccent(hoveredStar.color, theme);

        if (hoveredNode) {
          const childNodes = hoveredNode.childIds
            .map((id) => catalog.nodesById.get(id))
            .filter((n): n is NonNullable<typeof n> => Boolean(n));
          const directCards = catalog.cardsByNodeDirect.get(hoveredNode.id) ?? [];

          return (
            <div
              className="panel-surface"
              style={{
                position: 'fixed',
                top: 'calc(var(--titlebar-h) + 18px)',
                right: 'var(--page-margin)',
                width: 288,
                padding: '14px 16px',
                borderLeft: `2px solid ${previewAccent}`,
                pointerEvents: 'none',
                zIndex: 35,
              }}
            >
              <div className="t-meta" style={{ color: previewAccent }}>
                {dict.nodeKind[hoveredNode.kind]}
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, marginTop: 4, color: 'var(--text-1)' }}>
                {getNodeName(hoveredNode, locale)}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-2)' }}>
                {getNodeTagline(hoveredNode, locale)}
              </p>

              <div
                style={{
                  marginTop: 10,
                  paddingTop: 8,
                  borderTop: '1px solid var(--line)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 5,
                }}
              >
                {childNodes.length > 0
                  ? childNodes.slice(0, 6).map((ch) => (
                      <span
                        key={ch.id}
                        style={{
                          fontSize: 11,
                          padding: '2px 7px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-panel)',
                          color: 'var(--text-2)',
                        }}
                      >
                        {getNodeName(ch, locale)}
                      </span>
                    ))
                  : directCards.slice(0, 5).map((c) => (
                      <span
                        key={c.id}
                        style={{
                          fontSize: 11,
                          padding: '2px 7px',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-panel)',
                          color: 'var(--text-2)',
                        }}
                      >
                        {getCardTitle(c, locale)}
                      </span>
                    ))}
              </div>

              <div
                className="t-meta"
                style={{
                  marginTop: 9,
                  fontSize: 10.5,
                  color: 'var(--text-3)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '4px 10px',
                }}
              >
                {childNodes.length > 0 && <span>{dict.starSea.childrenCount(childNodes.length)}</span>}
                <span>{dict.starSea.cardsCount(hoveredStar.cardCount)}</span>
              </div>
              <div className="t-meta" style={{ marginTop: 6, fontSize: 10.5, color: previewAccent }}>
                {dict.starSea.clickToDive} →
              </div>
            </div>
          );
        }

        if (hoveredCard) {
          return (
            <div
              className="panel-surface"
              style={{
                position: 'fixed',
                top: 'calc(var(--titlebar-h) + 18px)',
                right: 'var(--page-margin)',
                width: 288,
                padding: '14px 16px',
                borderLeft: `2px solid ${previewAccent}`,
                pointerEvents: 'none',
                zIndex: 35,
              }}
            >
              <div
                className="t-meta"
                style={{ color: previewAccent, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Sparkles size={11} strokeWidth={1.8} />
                <span>{dict.difficulty[hoveredCard.difficulty]}</span>
              </div>
              <div style={{ fontSize: 16.5, fontWeight: 600, marginTop: 4, color: 'var(--text-1)' }}>
                {getCardTitle(hoveredCard, locale)}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-2)' }}>
                {getCardIntuition(hoveredCard, locale)}
              </p>
              <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {getCardTags(hoveredCard, locale)
                  .slice(0, 4)
                  .map((tag) => (
                    <span
                      key={tag}
                      className="t-meta"
                      style={{
                        fontSize: 10.5,
                        padding: '2px 7px',
                        border: '1px solid var(--line)',
                        borderRadius: 'var(--radius-panel)',
                      }}
                    >
                      #{tag}
                    </span>
                  ))}
              </div>
              <div className="t-meta" style={{ marginTop: 8, fontSize: 10.5, color: previewAccent }}>
                {dict.starSea.clickToReadCard} →
              </div>
            </div>
          );
        }

        return null;
      })()}

      {/* Bottom-Left: Active Constellation Identity, Recursive Ancestor Path & Network Stats */}
      <div
        style={{
          position: 'fixed',
          left: 'var(--page-margin)',
          bottom: 28,
          pointerEvents: 'none',
          maxWidth: '56vw',
          zIndex: 30,
        }}
      >
        {/* Depth & Network Metrics Strip */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <span
            className="t-meta"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 9px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid color-mix(in srgb, var(--accent) 45%, transparent)',
              color: 'var(--accent)',
              fontSize: 10.5,
              backgroundColor: 'color-mix(in srgb, var(--bg) 72%, transparent)',
            }}
          >
            <Network size={11} strokeWidth={1.8} />
            <span>{dict.starSea.depthBadge(currentDepth)}</span>
          </span>
          <span className="t-meta" style={{ fontSize: 11, color: 'var(--text-3)' }}>
            {dict.starSea.networkSummary(stars.length, scopeCards.length)}
          </span>
        </div>

        <SplitText
          key={`sea-hero-${parentNode?.id ?? 'root'}-${locale}`}
          text={parentNode ? getNodeName(parentNode, locale) : dict.starSea.heroTitle}
          className="t-display"
          as="h1"
          style={{ margin: 0, fontSize: 'clamp(30px, 3.2vw, 48px)', fontWeight: 600 }}
        />

        <p
          style={{
            margin: '6px 0 12px 1px',
            fontSize: 13.5,
            color: 'var(--text-2)',
            maxWidth: '46em',
          }}
        >
          {parentNode ? getNodeTagline(parentNode, locale) : dict.starSea.heroSubtitle}
        </p>

        {/* Interactive Ancestor Trail (at Depth > 0) OR Discipline Quick-Dive Summary (at Depth 0) */}
        {parentNode ? (
          <div
            data-ui-interactive="true"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'auto',
            }}
          >
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playClick(0);
                onDiveToNode(null);
              }}
              style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
            >
              {dict.nav.starSea}
            </button>
            {ancestors.map((anc, i) => {
              const isCurrent = i === ancestors.length - 1;
              return (
                <span key={anc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ChevronRight size={12} strokeWidth={1.6} style={{ color: 'var(--text-3)' }} />
                  <button
                    type="button"
                    className={`pill-btn ${isCurrent ? 'is-active' : ''}`}
                    onClick={() => {
                      if (!isCurrent) {
                        soundEngine.playClick(1);
                        onDiveToNode(anc.id);
                      }
                    }}
                    style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
                  >
                    {getNodeName(anc, locale)}
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <div
            className="t-meta"
            style={{
              fontSize: 11.5,
              color: 'var(--text-3)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span>
              {dict.starSea.rootSummary(
                catalog.rootNodes.length,
                catalog.allNodes.length,
                catalog.cards.length
              )}
            </span>
          </div>
        )}
      </div>

      {/* Bottom-Center: Operation Hint */}
      <div
        className="t-meta"
        style={{
          position: 'fixed',
          left: '50%',
          bottom: 10,
          transform: 'translateX(-50%)',
          opacity: showHint ? 0.78 : 0,
          transition: 'opacity 900ms var(--ease-main)',
          whiteSpace: 'nowrap',
          fontSize: 11,
        }}
      >
        {parentNode ? dict.starSea.diveHint : dict.starSea.orbitHint}
      </div>
    </div>
  );
}
