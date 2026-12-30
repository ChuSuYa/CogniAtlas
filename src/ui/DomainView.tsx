import { useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  FolderTree,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
} from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import { getNodeAncestors, type ResolvedNode } from '../content/tree';
import {
  getNodeName,
  getNodeTagline,
  t as getT,
} from '../app/i18n';
import { useAppStore, type FlipRect } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { SplitText } from './SplitText';
import { TaxonomyTree } from './TaxonomyTree';
import { ConceptCard } from './ConceptCard';
import { soundEngine } from '../audio/SoundEngine';

interface DomainViewProps {
  node: ResolvedNode;
  catalog: ContentCatalog;
  onBackToStarSea: (nodeId: string | null) => void;
  onOpenCard: (card: Card, flipRect: FlipRect | null) => void;
  onImportPack: () => void;
}

type DiffFilter = 'all' | 'beginner' | 'intermediate' | 'advanced';

/**
 * Recursive Branch Card Wall View (works at ANY node depth in the knowledge tree!):
 * Shows full ancestor trail, collapsible arbitrary-depth sidebar tree, child sub-cluster cards,
 * difficulty/mastery filters, and live animated ConceptCard wall.
 */
export function DomainView({
  node,
  catalog,
  onBackToStarSea,
  onOpenCard,
  onImportPack,
}: DomainViewProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const filterNodeId = useAppStore((s) => s.route.filterNodeId);
  const selectCardWallFilter = useAppStore((s) => s.selectCardWallFilter);

  const dict = getT(locale);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');

  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = scrollWrapRef.current;
    const content = scrollContentRef.current;
    if (!wrapper || !content || reducedMotion) return;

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
  }, [node.id, reducedMotion]);

  const activeScopeNode =
    (filterNodeId ? catalog.nodesById.get(filterNodeId) : null) ?? node;

  const branchCards = useMemo(
    () => catalog.cardsByNodeSubtree.get(node.id) ?? [],
    [catalog.cardsByNodeSubtree, node.id]
  );

  const scopeCards = useMemo(
    () => catalog.cardsByNodeSubtree.get(activeScopeNode.id) ?? [],
    [activeScopeNode.id, catalog.cardsByNodeSubtree]
  );

  const childNodes = useMemo(
    () =>
      activeScopeNode.childIds
        .map((id) => catalog.nodesById.get(id))
        .filter((n): n is ResolvedNode => Boolean(n)),
    [activeScopeNode.childIds, catalog.nodesById]
  );

  const ancestors = useMemo(
    () => getNodeAncestors(activeScopeNode.id, catalog.nodesById),
    [activeScopeNode.id, catalog.nodesById]
  );

  const filteredCards = useMemo(() => {
    return scopeCards.filter((c) => {
      if (diffFilter !== 'all' && c.difficulty !== diffFilter) return false;
      return true;
    });
  }, [diffFilter, scopeCards]);

  const nodeAccent = resolveReadableAccent(activeScopeNode.color, theme);

  return (
    <div
      ref={scrollWrapRef}
      style={{
        position: 'fixed',
        inset: 0,
        top: 'var(--titlebar-h)',
        zIndex: 'var(--z-view)',
        overflowY: 'auto',
        overflowX: 'hidden',
      }}
    >
      <div
        ref={scrollContentRef}
        style={{
          padding: '28px var(--page-margin) 96px',
          minHeight: '100%',
        }}
      >
        {/* Top Action Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 22,
          }}
        >
          <button
            type="button"
            className="pill-btn is-active"
            data-magnetic=""
            onClick={() => {
              soundEngine.playClick(0);
              onBackToStarSea(activeScopeNode.id);
            }}
          >
            <ArrowLeft size={14} strokeWidth={1.6} />
            <span>{dict.domain.backToStarNetwork}</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {branchCards.length > 0 && (
              <span className="t-mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
                {dict.starSea.cardsCount(branchCards.length)}
              </span>
            )}
            {node.childIds.length > 0 && (
              <button
                type="button"
                className="pill-btn"
                onClick={() => setSidebarOpen((v) => !v)}
                title={sidebarOpen ? dict.domain.collapseTree : dict.domain.expandTree}
              >
                {sidebarOpen ? (
                  <PanelLeftClose size={14} strokeWidth={1.6} />
                ) : (
                  <PanelLeftOpen size={14} strokeWidth={1.6} />
                )}
                <span>{sidebarOpen ? dict.domain.collapseTree : dict.domain.expandTree}</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Node Hero Header */}
        <header
          className="panel-surface"
          style={{
            padding: '26px 32px',
            marginBottom: 26,
            borderTop: `2px solid ${nodeAccent}`,
          }}
        >
          {/* Full Arbitrary-Depth Ancestor Path */}
          <div
            className="t-meta"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
              color: nodeAccent,
              marginBottom: 10,
            }}
          >
            <button
              type="button"
              onClick={() => onBackToStarSea(null)}
              style={{ color: 'var(--text-2)' }}
            >
              {dict.nav.starSea}
            </button>
            {ancestors.map((anc, idx) => {
              const isLast = idx === ancestors.length - 1;
              const isInsideViewRoot = anc.pathIds.includes(node.id);
              return (
                <span key={anc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ChevronRight size={12} strokeWidth={1.6} />
                  <button
                    type="button"
                    onClick={() => {
                      if (anc.id === node.id) selectCardWallFilter(null);
                      else if (isInsideViewRoot) selectCardWallFilter(anc.id);
                      else onBackToStarSea(anc.id);
                    }}
                    style={{
                      color: isLast ? nodeAccent : 'var(--text-2)',
                      fontWeight: isLast ? 600 : 400,
                    }}
                  >
                    {getNodeName(anc, locale)}
                  </button>
                </span>
              );
            })}
            <span style={{ opacity: 0.55, marginLeft: 4 }}>
              · {dict.nodeKind[activeScopeNode.kind]}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 16,
            }}
          >
            <div>
              <SplitText
                key={`${activeScopeNode.id}-${locale}`}
                text={getNodeName(activeScopeNode, locale)}
                className="t-h1"
                as="h1"
                style={{ margin: 0, fontSize: 'clamp(28px, 3vw, 44px)' }}
              />
              <p
                style={{
                  margin: '10px 0 0',
                  fontSize: 14.5,
                  color: 'var(--text-2)',
                  maxWidth: '50em',
                }}
              >
                {getNodeTagline(activeScopeNode, locale)}
              </p>
            </div>

            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playClick(2);
                onBackToStarSea(activeScopeNode.id);
              }}
              style={{ height: 32, padding: '0 14px', gap: 6 }}
            >
              <Compass size={13} strokeWidth={1.7} style={{ color: nodeAccent }} />
              <span>{dict.search.previewFlyStarSea}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace: Collapsible Recursive Tree + Child Sub-Clusters + Card Wall */}
        <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>
          {sidebarOpen && node.childIds.length > 0 && (
            <TaxonomyTree
              rootNode={node}
              nodesById={catalog.nodesById}
              accentColor={nodeAccent}
              activeFilterNodeId={filterNodeId}
              onSelectFilter={selectCardWallFilter}
            />
          )}

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Direct Child Sub-Clusters Grid */}
            {childNodes.length > 0 && (
              <section>
                <div
                  className="t-meta"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 12,
                    color: 'var(--text-2)',
                  }}
                >
                  <FolderTree size={12.5} strokeWidth={1.7} style={{ color: nodeAccent }} />
                  <span>{dict.domain.childBranchesTitle}</span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(228px, 1fr))',
                    gap: 12,
                  }}
                >
                  {childNodes.map((child) => {
                    const cCards = catalog.cardsByNodeSubtree.get(child.id) ?? [];
                    const chAccent = resolveReadableAccent(child.color, theme);
                    const grandChildren = child.childIds
                      .map((id) => catalog.nodesById.get(id))
                      .filter((n): n is ResolvedNode => Boolean(n));
                    return (
                      <div
                        key={child.id}
                        className="panel-surface"
                        style={{
                          padding: '15px 17px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 9,
                          borderTop: `2px solid color-mix(in srgb, ${chAccent} 45%, transparent)`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick(2);
                            selectCardWallFilter(child.id);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            textAlign: 'left',
                            width: '100%',
                          }}
                        >
                          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-1)' }}>
                            {getNodeName(child, locale)}
                          </span>
                          <span className="t-mono" style={{ fontSize: 11.5, color: chAccent }}>
                            {cCards.length}
                          </span>
                        </button>
                        <div className="t-meta" style={{ fontSize: 11 }}>
                          {dict.nodeKind[child.kind]} ·{' '}
                          {dict.domain.branchSummary(grandChildren.length, cCards.length)}
                        </div>
                        {grandChildren.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {grandChildren.slice(0, 5).map((gc) => (
                              <button
                                key={gc.id}
                                type="button"
                                className="pill-btn"
                                onClick={() => {
                                  soundEngine.playClick(2);
                                  selectCardWallFilter(gc.id);
                                }}
                                style={{ height: 23, padding: '0 8px', fontSize: 11 }}
                              >
                                {getNodeName(gc, locale)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {scopeCards.length > 0 ? (
              <>
                {/* Difficulty Filters */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(
                      [
                        ['all', dict.domain.allDifficulty],
                        ['beginner', dict.difficulty.beginner],
                        ['intermediate', dict.difficulty.intermediate],
                        ['advanced', dict.difficulty.advanced],
                      ] as Array<[DiffFilter, string]>
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        className={`pill-btn ${diffFilter === val ? 'is-active' : ''}`}
                        onClick={() => setDiffFilter(val)}
                        style={{ height: 28, padding: '0 12px', fontSize: 12 }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Concept Card Grid */}
                {filteredCards.length > 0 ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                      gap: 'var(--gutter)',
                    }}
                  >
                    {filteredCards.map((card, idx) => {
                      const leafNode = catalog.cardNodeById.get(card.id);
                      const cardColor = leafNode?.color ?? activeScopeNode.color;
                      return (
                        <ConceptCard
                          key={card.id}
                          card={card}
                          indexNumber={String(idx + 1).padStart(2, '0')}
                          topicLabel={leafNode ? getNodeName(leafNode, locale) : undefined}
                          accentColor={cardColor}
                          themeMode={theme}
                          reducedMotion={reducedMotion}
                          staggerIndex={idx}
                          onOpen={onOpenCard}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="panel-surface"
                    style={{
                      padding: 44,
                      textAlign: 'center',
                      color: 'var(--text-2)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <span>{dict.domain.emptyFilter}</span>
                    <button
                      type="button"
                      className="pill-btn is-active"
                      onClick={() => {
                        setDiffFilter('all');
                        selectCardWallFilter(null);
                      }}
                    >
                      {dict.domain.clearFilters}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div
                className="panel-surface"
                style={{
                  padding: '28px 32px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  borderStyle: 'dashed',
                }}
              >
                <div>
                  <div style={{ fontSize: 17, fontWeight: 500 }}>{dict.domain.pendingTitle}</div>
                  <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-2)' }}>
                    {dict.domain.pendingDesc}
                  </p>
                </div>
                <button
                  type="button"
                  className="pill-btn is-active"
                  data-magnetic=""
                  onClick={onImportPack}
                  style={{ height: 36, padding: '0 18px' }}
                >
                  <Upload size={14} strokeWidth={1.6} />
                  <span>{dict.domain.importPack}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
