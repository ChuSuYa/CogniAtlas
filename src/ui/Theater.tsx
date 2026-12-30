import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
} from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import { getNodeAncestors, type ResolvedNode } from '../content/tree';
import {
  getCardAnalogy,
  getCardDefinition,
  getCardIntuition,
  getCardNaming,
  getCardPitfalls,
  getCardSteps,
  getCardTags,
  getCardTitle,
  getCardUseCases,
  getNodeName,
  getNodePathString,
  t as getT,
} from '../app/i18n';
import { useAppStore } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { MotionPlayer } from './MotionPlayer';
import { openExternalUrl } from '../native/tauriBridge';
import { soundEngine } from '../audio/SoundEngine';

interface TheaterProps {
  card: Card;
  leafNode: ResolvedNode;
  catalog: ContentCatalog;
  onClose: () => void;
  onSwitchCard: (card: Card) => void;
  onFlyToNode: (nodeId: string) => void;
}

/**
 * Reading Theater (100% pure single-language zh / en, recursive knowledge path aware):
 * - Shared-element FLIP entrance from ConceptCard stage rect
 * - Upper 58vh radiant MotionPlayer synced to global locale
 * - Lower 12-col editorial spread with synchronized step jump, full recursive lineage path,
 *   cross-domain analogy, applications, pitfalls, mastery toggle, related concepts, references, and notes
 */
export function Theater({
  card,
  leafNode,
  catalog,
  onClose,
  onSwitchCard,
  onFlyToNode,
}: TheaterProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const flipRect = useAppStore((s) => s.theaterFlipRect);
  const noteText = useAppStore((s) => s.notes[card.id] ?? '');
  const isFavorite = useAppStore((s) => s.favorites.includes(card.id));

  const setCardNote = useAppStore((s) => s.setCardNote);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const dict = getT(locale);
  const accentColor = resolveReadableAccent(leafNode.color, theme);
  const pitfallAccent = resolveReadableAccent('#E58E4D', theme);

  const [activePhaseId, setActivePhaseId] = useState(card.motion.phases[0]?.id ?? '');
  const [seekRequest, setSeekRequest] = useState<{ t: number; seq: number } | null>(null);
  const [entering, setEntering] = useState(true);

  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const stageShellRef = useRef<HTMLDivElement>(null);

  // Sibling navigation within the same parent/leaf stack (or nearest ancestor with > 1 cards)
  const siblingCards = useMemo(() => {
    const direct = catalog.cardsByNodeSubtree.get(leafNode.id) ?? [];
    if (direct.length > 1) return direct;
    if (leafNode.parentId) {
      const parentList = catalog.cardsByNodeSubtree.get(leafNode.parentId) ?? [];
      if (parentList.length > 1) return parentList;
    }
    return [card];
  }, [card, catalog.cardsByNodeSubtree, leafNode.id, leafNode.parentId]);

  const currentIdx = siblingCards.findIndex((c) => c.id === card.id);
  const prevCard = currentIdx > 0 ? siblingCards[currentIdx - 1] : null;
  const nextCard =
    currentIdx >= 0 && currentIdx < siblingCards.length - 1
      ? siblingCards[currentIdx + 1]
      : null;

  const relatedCards = useMemo(() => {
    return card.relatedIds
      .map((id) => catalog.cardsById.get(id))
      .filter((c): c is Card => Boolean(c));
  }, [card.relatedIds, catalog.cardsById]);

  const ancestors = useMemo(
    () => getNodeAncestors(leafNode.id, catalog.nodesById),
    [catalog.nodesById, leafNode.id]
  );

  const localizedTitle = getCardTitle(card, locale);
  const localizedIntuition = getCardIntuition(card, locale);
  const localizedDefinition = getCardDefinition(card, locale);
  const localizedNaming = getCardNaming(card, locale);
  const localizedAnalogy = getCardAnalogy(card, locale);
  const localizedSteps = getCardSteps(card, locale);
  const localizedUseCases = getCardUseCases(card, locale);
  const localizedPitfalls = getCardPitfalls(card, locale);
  const localizedTags = getCardTags(card, locale);

  useLayoutEffect(() => {
    const el = stageShellRef.current;
    if (!el || !flipRect || reducedMotion) {
      setEntering(false);
      return;
    }
    const target = el.getBoundingClientRect();
    if (target.width <= 0 || target.height <= 0) {
      setEntering(false);
      return;
    }
    const dx = flipRect.left - target.left;
    const dy = flipRect.top - target.top;
    const sx = Math.max(0.2, flipRect.width / target.width);
    const sy = Math.max(0.2, flipRect.height / target.height);

    el.style.transformOrigin = 'top left';
    el.style.transition = 'none';
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
    void el.offsetWidth;
    el.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
    const timer = setTimeout(() => {
      el.style.transition = '';
      el.style.transform = '';
      setEntering(false);
    }, 430);
    return () => clearTimeout(timer);
  }, [card.id, flipRect, reducedMotion]);

  useEffect(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')
    ) {
      active.blur();
    }
  }, [card.id]);

  useEffect(() => {
    const wrapper = scrollWrapRef.current;
    const content = scrollContentRef.current;
    if (!wrapper || !content) return;
    wrapper.scrollTop = 0;
    if (reducedMotion) return;

    const lenis = new Lenis({
      wrapper,
      content,
      lerp: 0.09,
      smoothWheel: true,
    });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [card.id, reducedMotion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowLeft' && prevCard) {
        e.preventDefault();
        soundEngine.playClick(1);
        onSwitchCard(prevCard);
      } else if (e.key === 'ArrowRight' && nextCard) {
        e.preventDefault();
        soundEngine.playClick(2);
        onSwitchCard(nextCard);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextCard, onSwitchCard, prevCard]);

  const handleStepClick = (phaseId: string) => {
    const phase = card.motion.phases.find((p) => p.id === phaseId);
    if (!phase) return;
    soundEngine.playPhaseTick();
    setActivePhaseId(phase.id);
    setSeekRequest((prev) => ({ t: phase.start + 0.002, seq: (prev?.seq ?? 0) + 1 }));
  };

  return (
    <div
      ref={scrollWrapRef}
      style={{
        position: 'fixed',
        inset: 0,
        top: 'var(--titlebar-h)',
        zIndex: 'var(--z-theater)',
        overflowY: 'auto',
        overflowX: 'hidden',
      }}
    >
      <div
        ref={scrollContentRef}
        style={{
          padding: '20px var(--page-margin) 112px',
          minHeight: '100%',
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button
              type="button"
              className="pill-btn"
              data-magnetic=""
              onClick={() => {
                soundEngine.playClick(0);
                onClose();
              }}
            >
              <ArrowLeft size={14} strokeWidth={1.6} />
              <span>{dict.theater.back}</span>
            </button>

            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: 'var(--text-1)' }}>
              {localizedTitle}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="pill-btn"
              disabled={!prevCard}
              onClick={() => prevCard && onSwitchCard(prevCard)}
              style={{ opacity: prevCard ? 1 : 0.35, height: 30, padding: '0 12px', fontSize: 12 }}
              title={
                prevCard
                  ? dict.theater.prevTitle(getCardTitle(prevCard, locale))
                  : dict.theater.firstCard
              }
            >
              <ChevronLeft size={14} strokeWidth={1.6} />
              <span>{dict.theater.prevCard}</span>
            </button>
            <span className="t-mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
              {String(Math.max(1, currentIdx + 1)).padStart(2, '0')} /{' '}
              {String(siblingCards.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              className="pill-btn"
              disabled={!nextCard}
              onClick={() => nextCard && onSwitchCard(nextCard)}
              style={{ opacity: nextCard ? 1 : 0.35, height: 30, padding: '0 12px', fontSize: 12 }}
              title={
                nextCard
                  ? dict.theater.nextTitle(getCardTitle(nextCard, locale))
                  : dict.theater.lastCard
              }
            >
              <span>{dict.theater.nextCard}</span>
              <ChevronRight size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* Upper Half: 58vh Motion Stage */}
        <div ref={stageShellRef}>
          <MotionPlayer
            card={card}
            accentColor={leafNode.color}
            themeMode={theme}
            reducedMotion={reducedMotion}
            seekRequest={seekRequest}
            onActivePhaseChange={setActivePhaseId}
            stageHeight="58vh"
          />
        </div>

        {/* Lower Half: 12-Column Reading Spread */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 7fr) minmax(290px, 4fr)',
            gap: 'var(--gutter)',
            marginTop: 36,
            alignItems: 'start',
            opacity: entering ? 0 : 1,
            transform: entering ? 'translateY(14px)' : 'translateY(0)',
            transition: 'opacity 380ms var(--ease-main), transform 380ms var(--ease-main)',
          }}
        >
          {/* Left Column */}
          <article
            data-selectable="true"
            className="panel-surface"
            style={{
              padding: '34px 38px',
              display: 'flex',
              flexDirection: 'column',
              gap: 34,
            }}
          >
            <section>
              <div className="t-meta" style={{ color: accentColor, marginBottom: 10 }}>
                {dict.theater.sectionIntuition}
              </div>
              <h2 className="t-h2" style={{ margin: 0, lineHeight: 1.45 }}>
                {localizedIntuition}
              </h2>
            </section>

            <section>
              <div className="t-meta" style={{ marginBottom: 10 }}>
                {dict.theater.sectionDefinition}
              </div>
              <p className="t-body" style={{ margin: 0 }}>
                {localizedDefinition}
              </p>
              {localizedNaming && (
                <p
                  style={{
                    margin: '14px 0 0',
                    fontSize: 13.5,
                    color: 'var(--text-2)',
                    maxWidth: '42em',
                    paddingTop: 12,
                    borderTop: '1px solid var(--line)',
                  }}
                >
                  <span className="t-meta" style={{ marginRight: 8, color: 'var(--text-3)' }}>
                    {dict.theater.namingOrigin}
                  </span>
                  {localizedNaming}
                </p>
              )}
            </section>

            <section
              style={{
                borderLeft: `2px solid ${accentColor}`,
                paddingLeft: 20,
                paddingTop: 4,
                paddingBottom: 4,
              }}
            >
              <div className="t-meta" style={{ color: accentColor, marginBottom: 8 }}>
                {dict.theater.sectionAnalogy} · {localizedAnalogy.audience}
              </div>
              <p className="t-body" style={{ margin: 0, color: 'var(--text-1)' }}>
                {localizedAnalogy.content}
              </p>
            </section>

            <section>
              <div className="t-meta" style={{ marginBottom: 14 }}>
                {dict.theater.sectionMechanism} · {dict.theater.mechanismHint}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {localizedSteps.map((step, idx) => {
                  const isActive = step.phaseId === activePhaseId;
                  return (
                    <button
                      key={`${step.phaseId}-${idx}`}
                      type="button"
                      onClick={() => handleStepClick(step.phaseId)}
                      style={{
                        textAlign: 'left',
                        padding: '14px 18px',
                        borderRadius: 'var(--radius-panel)',
                        border: `1px solid ${isActive ? `color-mix(in srgb, ${accentColor} 55%, transparent)` : 'var(--line)'}`,
                        borderLeft: `2px solid ${isActive ? accentColor : 'var(--line-strong)'}`,
                        backgroundColor: isActive
                          ? `color-mix(in srgb, ${accentColor} 7%, transparent)`
                          : 'transparent',
                        transition: 'border-color 220ms ease, background-color 220ms ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          className="t-mono"
                          style={{
                            fontSize: 11.5,
                            color: isActive ? accentColor : 'var(--text-3)',
                          }}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-1)' }}>
                          {step.title}
                        </span>
                      </div>
                      <p
                        style={{
                          margin: '6px 0 0 26px',
                          fontSize: 14,
                          lineHeight: 1.7,
                          color: 'var(--text-2)',
                        }}
                      >
                        {step.body}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28 }}>
              <section>
                <div className="t-meta" style={{ marginBottom: 10 }}>
                  {dict.theater.sectionApplications}
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 14, lineHeight: 1.75 }}>
                  {localizedUseCases.map((u, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      {u}
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <div className="t-meta" style={{ color: pitfallAccent, marginBottom: 10 }}>
                  {dict.theater.sectionPitfalls}
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-2)', fontSize: 14, lineHeight: 1.75 }}>
                  {localizedPitfalls.map((p, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      {p}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </article>

          {/* Right Sticky Rail */}
          <aside
            style={{
              position: 'sticky',
              top: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            {/* Recursive Lineage Path & Mastery Panel */}
            <div
              className="panel-surface"
              style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 15 }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    lineHeight: 1.5,
                  }}
                >
                  {ancestors.map((anc, idx) => (
                    <span key={anc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {idx > 0 && <ChevronRight size={11} strokeWidth={1.6} style={{ color: 'var(--text-3)' }} />}
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick(1);
                          onFlyToNode(anc.id);
                        }}
                        style={{
                          color: idx === ancestors.length - 1 ? accentColor : 'var(--text-2)',
                          fontWeight: idx === ancestors.length - 1 ? 600 : 400,
                        }}
                      >
                        {getNodeName(anc, locale)}
                      </button>
                    </span>
                  ))}
                </div>
                <div className="t-meta" style={{ fontSize: 11, marginTop: 6, color: 'var(--text-3)' }}>
                  {dict.difficulty[card.difficulty]} · {dict.nodeKind[leafNode.kind]}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 11 }}>
                  {localizedTags.map((tag) => (
                    <span
                      key={tag}
                      className="t-mono"
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-panel)',
                        border: '1px solid var(--line)',
                        color: 'var(--text-2)',
                      }}
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    soundEngine.playClick(2);
                    onFlyToNode(leafNode.id);
                  }}
                  style={{ width: '100%', justifyContent: 'center', marginTop: 12, height: 30, fontSize: 12 }}
                >
                  <Compass size={12.5} strokeWidth={1.7} style={{ color: accentColor }} />
                  <span>{dict.search.previewGoLayer}</span>
                </button>
              </div>

              <div style={{ paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <button
                  type="button"
                  className={`pill-btn ${isFavorite ? 'is-active' : ''}`}
                  onClick={() => {
                    soundEngine.playClick(4);
                    toggleFavorite(card.id);
                  }}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  <Bookmark size={13} strokeWidth={1.6} />
                  <span>{isFavorite ? dict.theater.favoriteActive : dict.theater.favoriteInactive}</span>
                </button>
              </div>
            </div>

            {/* Related Concepts */}
            <div className="panel-surface" style={{ padding: '20px 24px' }}>
              <div className="t-meta" style={{ marginBottom: 12 }}>
                {dict.theater.sectionRelated(relatedCards.length)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {relatedCards.map((rel) => {
                  const relLeaf = catalog.cardNodeById.get(rel.id);
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      data-cursor={dict.cursor.view}
                      onClick={() => {
                        soundEngine.playClick(3);
                        onSwitchCard(rel);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-panel)',
                        border: '1px solid var(--line)',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-1)' }}>
                          {getCardTitle(rel, locale)}
                        </div>
                        <div
                          className="t-meta"
                          style={{
                            fontSize: 10.5,
                            marginTop: 2,
                            color: relLeaf ? resolveReadableAccent(relLeaf.color, theme) : 'var(--text-3)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {relLeaf ? getNodePathString(relLeaf, catalog.nodesById, locale) : ''}
                        </div>
                      </div>
                      <ArrowRight size={13} strokeWidth={1.5} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Authoritative References */}
            <div className="panel-surface" style={{ padding: '20px 24px' }}>
              <div className="t-meta" style={{ marginBottom: 12 }}>
                {dict.theater.sectionReferences}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {card.references.map((ref, idx) => (
                  <a
                    key={idx}
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-cursor={dict.cursor.open}
                    onClick={(e) => {
                      e.preventDefault();
                      void openExternalUrl(ref.url);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 10,
                      textDecoration: 'none',
                      padding: '8px 0',
                      borderBottom: idx < card.references.length - 1 ? '1px solid var(--line)' : 'none',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-1)', lineHeight: 1.45 }}>
                        {ref.title}
                      </div>
                      <div className="t-meta" style={{ fontSize: 10.5, marginTop: 3 }}>
                        {ref.source}
                        {ref.status === 'manual-check' ? ` · ${dict.theater.manualCheck}` : ''}
                      </div>
                    </div>
                    <ArrowUpRight size={14} strokeWidth={1.6} style={{ color: 'var(--text-3)', flexShrink: 0, marginTop: 2 }} />
                  </a>
                ))}
              </div>
            </div>

            {/* Personal Notes */}
            <div className="panel-surface" style={{ padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <span className="t-meta">{dict.theater.sectionNotes}</span>
                <span className="t-meta" style={{ fontSize: 10.5 }}>
                  {dict.theater.autoSave}
                </span>
              </div>
              <textarea
                value={noteText}
                onChange={(e) => setCardNote(card.id, e.target.value)}
                placeholder={dict.theater.notesPlaceholder}
                rows={4}
                style={{
                  width: '100%',
                  resize: 'vertical',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-panel)',
                  padding: '10px 12px',
                  color: 'var(--text-1)',
                  fontSize: 13.5,
                  lineHeight: 1.65,
                }}
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
