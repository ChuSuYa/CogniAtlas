import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Compass,
  CornerDownLeft,
  FolderTree,
  LayoutGrid,
  Layers,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import {
  enrichSearchIndexWithPinyin,
  runOmniSearch,
  type MatchField,
  type SearchHit,
  type TaxonomySearchHit,
} from '../content/search';
import {
  getCardIntuition,
  getCardTags,
  getCardTitle,
  getNodeName,
  getNodePathString,
  t as getT,
  type Locale,
} from '../app/i18n';
import { useAppStore } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { resolveMotionScene } from '../motion/registry';
import { motionScheduler } from '../motion/scheduler';
import { soundEngine } from '../audio/SoundEngine';

interface OmniSearchProps {
  open: boolean;
  overStarSea?: boolean;
  catalog: ContentCatalog;
  onClose: () => void;
  onSelectCard: (card: Card) => void;
  onFlyToNode: (nodeId: string) => void;
  onOpenCardWall: (nodeId: string) => void;
  onLiveMatchesChange?: (
    query: string,
    matchedStarIds: Set<string> | null,
    matchedRootCount: number,
    topAccentColor: string | null,
    totalCardHits: number
  ) => void;
}

type SearchScope = 'all' | 'taxonomy' | 'cards';
type DiffFilter = 'all' | Card['difficulty'];

type UnifiedItem =
  | { kind: 'taxonomy'; key: string; hit: TaxonomySearchHit }
  | { kind: 'card'; key: string; hit: SearchHit };

function HighlightedText({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter((tok) => tok.length > 0)
    .sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return <>{text}</>;

  const escaped = tokens.map((tok) => tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);

  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="search-hl">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function LiveMotionPreview({
  card,
  accentColor,
  themeMode,
  locale,
  reducedMotion,
}: {
  card: Card;
  accentColor: string;
  themeMode: 'dark' | 'light';
  locale: Locale;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleId = `omni-preview:${card.id}`;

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
      labels: locale === 'en' ? 'en' : 'zh',
      durationSec: card.motion.durationSec,
      params: card.motion.params,
      priority: true,
      wantsPlay: !reducedMotion,
      speed: 1,
      t: reducedMotion ? 0.35 : 0,
    });

    return () => {
      motionScheduler.unregister(handleId);
    };
  }, [
    accentColor,
    card.id,
    card.motion.durationSec,
    card.motion.kind,
    card.motion.params,
    card.motion.scene,
    handleId,
    locale,
    reducedMotion,
    themeMode,
  ]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        aspectRatio: '16 / 10',
        maxHeight: 176,
        display: 'block',
        borderRadius: 'var(--radius-panel)',
        border: '1px solid var(--line)',
        backgroundColor: themeMode === 'dark' ? '#07080B' : '#F7F5EF',
      }}
    />
  );
}

function getMatchReasonLabel(field: MatchField, locale: Locale): string {
  const s = getT(locale).search;
  switch (field) {
    case 'title':
      return s.matchTitle;
    case 'pinyin':
      return s.matchPinyin;
    case 'taxonomy':
      return s.matchTaxonomy;
    case 'tag':
      return s.matchTag;
    case 'analogy':
      return s.matchAnalogy;
    case 'fuzzy':
      return s.matchFuzzy;
    default:
      return s.matchBody;
  }
}

/**
 * Summonable Floating Real-Time Omni-Search Overlay:
 * - Hidden by default so the 3D Star Sea remains 100% pure and unobstructed
 * - Summoned on demand via TitleBar search pill, Ctrl+K, or `/` as a sleek floating Spotlight panel
 * - Highlights matching 3D stars in real time right behind the translucent backdrop on Star Sea
 * - Split-pane instant 60fps Canvas 2D motion preview + direct fly-to-constellation / open-card-wall actions
 */
export function OmniSearch({
  open,
  overStarSea = false,
  catalog,
  onClose,
  onSelectCard,
  onFlyToNode,
  onOpenCardWall,
  onLiveMatchesChange,
}: OmniSearchProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const recentSearches = useAppStore((s) => s.recentSearches);
  const addRecentSearch = useAppStore((s) => s.addRecentSearch);
  const clearRecentSearches = useAppStore((s) => s.clearRecentSearches);

  const dict = getT(locale);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pinyinVersion, setPinyinVersion] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (!open) return;
    let active = true;
    void enrichSearchIndexWithPinyin(
      catalog.searchIndex,
      catalog.taxonomySearchIndex
    ).then((updated) => {
      if (active && updated) setPinyinVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [catalog.searchIndex, catalog.taxonomySearchIndex, open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setScope('all');
      setDiffFilter('all');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 16);
    } else {
      onLiveMatchesChange?.('', null, 0, null, 0);
    }
  }, [onLiveMatchesChange, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (query.trim().length > 0) {
        setQuery('');
        inputRef.current?.focus();
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, open, query]);

  const result = useMemo(() => {
    void pinyinVersion;
    return runOmniSearch({
      query,
      cardIndex: catalog.searchIndex,
      taxonomyIndex: catalog.taxonomySearchIndex,
      tree: catalog.tree,
      locale,
      scope,
      difficulty: diffFilter,
      taxonomyLimit: 10,
      cardLimit: 28,
    });
  }, [
    catalog.searchIndex,
    catalog.taxonomySearchIndex,
    catalog.tree,
    diffFilter,
    locale,
    pinyinVersion,
    query,
    scope,
  ]);

  useEffect(() => {
    if (!onLiveMatchesChange) return;
    const trimmed = open ? query.trim() : '';
    if (!trimmed) {
      onLiveMatchesChange('', null, 0, null, 0);
    } else {
      const topAccent = result.topNodeId
        ? (catalog.nodesById.get(result.topNodeId)?.color ?? null)
        : null;
      onLiveMatchesChange(
        trimmed,
        result.matchedStarIds,
        result.matchedRootIds.size,
        topAccent,
        result.cardHits.length
      );
    }
  }, [
    catalog.nodesById,
    onLiveMatchesChange,
    open,
    query,
    result.cardHits.length,
    result.matchedRootIds.size,
    result.matchedStarIds,
    result.topNodeId,
  ]);

  useEffect(() => {
    return () => {
      onLiveMatchesChange?.('', null, 0, null, 0);
    };
  }, [onLiveMatchesChange]);

  const unifiedItems = useMemo<UnifiedItem[]>(() => {
    const list: UnifiedItem[] = [];
    for (const th of result.taxonomyHits) {
      list.push({ kind: 'taxonomy', key: th.item.id, hit: th });
    }
    for (const ch of result.cardHits) {
      list.push({ kind: 'card', key: `card:${ch.card.id}`, hit: ch });
    }
    return list;
  }, [result.cardHits, result.taxonomyHits]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, scope, diffFilter]);

  const activeItem = unifiedItems[selectedIdx] ?? unifiedItems[0] ?? null;

  useEffect(() => {
    if (!activeItem) return;
    const el = itemRefs.current.get(activeItem.key);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeItem]);

  const activateItem = useCallback(
    (item: UnifiedItem) => {
      if (query.trim()) addRecentSearch(query.trim());
      soundEngine.playClick(3);
      if (item.kind === 'card') {
        onSelectCard(item.hit.card);
        onClose();
      } else {
        onFlyToNode(item.hit.item.node.id);
        onClose();
      }
    },
    [addRecentSearch, onClose, onFlyToNode, onSelectCard, query]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (unifiedItems.length > 0 ? (i + 1) % unifiedItems.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) =>
        unifiedItems.length > 0 ? (i - 1 + unifiedItems.length) % unifiedItems.length : 0
      );
      return;
    }
    if (e.key === 'Enter' && activeItem && query.trim().length > 0) {
      e.preventDefault();
      activateItem(activeItem);
    }
  };

  if (!open) return null;

  const hasQuery = query.trim().length > 0;
  const totalCount = result.taxonomyHits.length + result.cardHits.length;

  const renderCardPath = (card: Card): string => {
    const leaf = catalog.cardNodeById.get(card.id);
    return leaf ? getNodePathString(leaf, catalog.nodesById, locale) : '';
  };

  const renderPreviewPane = () => {
    if (!hasQuery || !activeItem) {
      return (
        <div
          style={{
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            color: 'var(--text-3)',
          }}
        >
          <Sparkles size={17} strokeWidth={1.6} style={{ color: 'var(--accent)', opacity: 0.85 }} />
          <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-2)' }}>
            {dict.search.previewSelectHint}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
            <div className="t-meta" style={{ fontSize: 10.5 }}>
              {dict.search.disciplinesQuickTitle}
            </div>
            {catalog.rootNodes.slice(0, 6).map((root) => (
              <button
                key={root.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick(2);
                  onFlyToNode(root.id);
                  onClose();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-panel)',
                  fontSize: 12,
                  color: 'var(--text-1)',
                  textAlign: 'left',
                }}
              >
                <span>{getNodeName(root, locale)}</span>
                <span className="t-meta" style={{ fontSize: 10 }}>
                  {root.subtreeCardIds.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeItem.kind === 'card') {
      const card = activeItem.hit.card;
      const leaf = catalog.cardNodeById.get(card.id);
      const rawColor = leaf?.color ?? '#3DDC97';
      const accent = resolveReadableAccent(rawColor, theme);

      return (
        <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <LiveMotionPreview
            card={card}
            accentColor={rawColor}
            themeMode={theme}
            locale={locale}
            reducedMotion={reducedMotion}
          />

          <div>
            <div className="t-meta" style={{ color: accent, fontSize: 10.5, lineHeight: 1.4 }}>
              {renderCardPath(card)}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', marginTop: 3 }}>
              {getCardTitle(card, locale)}
            </div>
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 12.5,
                lineHeight: 1.55,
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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            <span
              className="t-meta"
              style={{
                padding: '2px 7px',
                border: `1px solid color-mix(in srgb, ${accent} 45%, transparent)`,
                color: accent,
                borderRadius: 'var(--radius-panel)',
                fontSize: 10,
              }}
            >
              {dict.difficulty[card.difficulty]}
            </span>
            {getCardTags(card, locale)
              .slice(0, 2)
              .map((tag) => (
                <span
                  key={tag}
                  className="t-meta"
                  style={{
                    padding: '2px 7px',
                    border: '1px solid var(--line)',
                    borderRadius: 'var(--radius-panel)',
                    fontSize: 10,
                  }}
                >
                  #{tag}
                </span>
              ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 2 }}>
            <button
              type="button"
              className="pill-btn is-active"
              onClick={() => activateItem(activeItem)}
              style={{ justifyContent: 'center', height: 32, padding: '0 10px', fontSize: 12 }}
            >
              <span>{dict.search.previewOpenCard}</span>
              <CornerDownLeft size={12} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                if (!leaf) return;
                if (query.trim()) addRecentSearch(query.trim());
                soundEngine.playClick(2);
                onFlyToNode(leaf.id);
                onClose();
              }}
              style={{ justifyContent: 'center', height: 32, padding: '0 10px', fontSize: 12 }}
            >
              <Compass size={12} strokeWidth={1.6} />
              <span>{dict.search.previewGoLayer}</span>
            </button>
          </div>
        </div>
      );
    }

    // Taxonomy node preview
    const node = activeItem.hit.item.node;
    const accent = resolveReadableAccent(node.color, theme);
    const childLabels =
      node.childIds.length > 0
        ? node.childIds
            .map((id) => catalog.nodesById.get(id))
            .filter((n): n is NonNullable<typeof n> => Boolean(n))
            .map((n) => getNodeName(n, locale))
        : (catalog.cardsByNodeDirect.get(node.id) ?? []).map((c) => getCardTitle(c, locale));

    return (
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-panel)',
            border: `1px solid color-mix(in srgb, ${accent} 42%, transparent)`,
            borderLeft: `3px solid ${accent}`,
            backgroundColor: `color-mix(in srgb, ${accent} 6%, var(--surface-solid))`,
          }}
        >
          <div className="t-meta" style={{ color: accent, fontSize: 10.5 }}>
            {dict.nodeKind[node.kind]} · {getNodePathString(node, catalog.nodesById, locale)}
          </div>
          <div style={{ fontSize: 17.5, fontWeight: 600, color: 'var(--text-1)', marginTop: 4 }}>
            {getNodeName(node, locale)}
          </div>
          <div className="t-meta" style={{ marginTop: 4, fontSize: 10.5, color: 'var(--text-2)' }}>
            {dict.search.previewCardsInLayer(node.subtreeCardIds.length)}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {childLabels.slice(0, 6).map((label) => (
            <div
              key={label}
              style={{
                padding: '6px 10px',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-panel)',
                fontSize: 12.5,
                color: 'var(--text-2)',
              }}
            >
              {label}
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
          <button
            type="button"
            className="pill-btn is-active"
            onClick={() => activateItem(activeItem)}
            style={{ justifyContent: 'center', height: 33, padding: '0 10px', fontSize: 12 }}
          >
            <Compass size={12.5} strokeWidth={1.7} />
            <span>{dict.search.previewFlyStarSea}</span>
          </button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              if (query.trim()) addRecentSearch(query.trim());
              soundEngine.playClick(2);
              onOpenCardWall(node.id);
              onClose();
            }}
            style={{ justifyContent: 'center', height: 33, padding: '0 10px', fontSize: 12 }}
          >
            <LayoutGrid size={12.5} strokeWidth={1.7} />
            <span>{dict.search.previewOpenCardWall}</span>
          </button>
        </div>
      </div>
    );
  };

  let runningIndex = -1;

  const shell = (
    <div
      className="floating-search-panel"
      data-ui-interactive="true"
      style={{
        width: 'min(880px, 92vw)',
        backgroundColor: 'var(--surface-solid)',
        border: `1px solid ${hasQuery ? 'var(--accent)' : 'var(--line-strong)'}`,
        borderRadius: 'var(--radius-panel)',
        boxShadow:
          theme === 'dark'
            ? '0 24px 64px rgba(0, 0, 0, 0.54)'
            : '0 20px 52px rgba(20, 20, 24, 0.16)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      {/* Search Input Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '13px 18px',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <Search
          size={17}
          strokeWidth={1.8}
          style={{ color: 'var(--accent)', flexShrink: 0 }}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          aria-label={dict.search.dialogAria}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={dict.search.dockPlaceholder}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-1)',
            fontSize: 14.5,
            lineHeight: 1.4,
          }}
        />

        {hasQuery && (
          <>
            <span
              className="t-meta"
              style={{
                color: 'var(--accent)',
                fontSize: 11,
                whiteSpace: 'nowrap',
                padding: '2px 8px',
                border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                borderRadius: 'var(--radius-pill)',
              }}
            >
              {dict.search.statsMatches(totalCount, result.elapsedMs.toFixed(1))}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              title={dict.search.clear}
              aria-label={dict.search.clear}
              style={{
                width: 24,
                height: 24,
                display: 'grid',
                placeItems: 'center',
                color: 'var(--text-2)',
              }}
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          className="t-meta"
          style={{
            fontSize: 11,
            padding: '3px 9px',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-panel)',
            color: 'var(--text-2)',
            whiteSpace: 'nowrap',
          }}
        >
          {dict.search.closeEsc}
        </button>
      </div>

      {/* Live Split-Pane Search Results */}
      <>
          {/* Scope & Difficulty Filter Strip */}
          <div
            style={{
              padding: '8px 16px',
              borderBottom: '1px solid var(--line)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              backgroundColor: 'var(--surface)',
            }}
          >
            <div style={{ display: 'flex', gap: 6 }}>
              {(
                [
                  ['all', dict.search.scopeAll],
                  ['taxonomy', dict.search.scopeTaxonomy],
                  ['cards', dict.search.scopeCards],
                ] as Array<[SearchScope, string]>
              ).map(([sc, label]) => (
                <button
                  key={sc}
                  type="button"
                  className={`pill-btn ${scope === sc ? 'is-active' : ''}`}
                  onClick={() => setScope(sc)}
                  style={{ height: 25, padding: '0 10px', fontSize: 11.5 }}
                >
                  {label}
                </button>
              ))}
            </div>

            {scope !== 'taxonomy' && (
              <div style={{ display: 'flex', gap: 5 }}>
                {(
                  [
                    ['all', dict.search.allDifficulty],
                    ['beginner', dict.difficulty.beginner],
                    ['intermediate', dict.difficulty.intermediate],
                    ['advanced', dict.difficulty.advanced],
                  ] as Array<[DiffFilter, string]>
                ).map(([df, label]) => (
                  <button
                    key={df}
                    type="button"
                    className={`pill-btn ${diffFilter === df ? 'is-active' : ''}`}
                    onClick={() => setDiffFilter(df)}
                    style={{ height: 24, padding: '0 9px', fontSize: 11 }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Split-Pane Body: Fixed Height with Independent Scroll Panes */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.32fr) minmax(276px, 0.92fr)',
              height: 'min(436px, 56vh)',
              overflow: 'hidden',
            }}
          >
            {/* Left Results Pane */}
            <div
              style={{
                height: '100%',
                minHeight: 0,
                overflowY: 'auto',
                borderRight: '1px solid var(--line)',
                padding: '10px 0',
              }}
            >
              {!hasQuery ? (
                <div style={{ padding: '8px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {recentSearches.length > 0 && (
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 8,
                        }}
                      >
                        <span
                          className="t-meta"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11 }}
                        >
                          <Clock size={11.5} strokeWidth={1.7} />
                          <span>{dict.search.recentTitle}</span>
                        </span>
                        <button
                          type="button"
                          className="t-meta"
                          onClick={clearRecentSearches}
                          style={{ fontSize: 10.5, color: 'var(--text-3)' }}
                        >
                          {dict.search.clearRecent}
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {recentSearches.map((rq) => (
                          <button
                            key={rq}
                            type="button"
                            className="pill-btn"
                            onClick={() => setQuery(rq)}
                            style={{ height: 26, padding: '0 10px', fontSize: 12 }}
                          >
                            {rq}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="t-meta" style={{ marginBottom: 8, fontSize: 11 }}>
                      {dict.search.hotTitle}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {dict.search.hotQueries.map((hq) => (
                        <button
                          key={hq}
                          type="button"
                          className="pill-btn"
                          onClick={() => setQuery(hq)}
                          style={{ height: 27, padding: '0 11px', fontSize: 12 }}
                        >
                          {hq}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : totalCount === 0 ? (
                <div style={{ padding: '44px 24px', textAlign: 'center', color: 'var(--text-2)' }}>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{dict.search.emptyState(query)}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
                    {dict.search.emptySubHint}
                  </div>
                </div>
              ) : (
                <>
                  {/* Taxonomy Hierarchy Hits */}
                  {result.taxonomyHits.length > 0 && (
                    <div style={{ marginBottom: 8 }}>
                      <div
                        className="t-meta"
                        style={{
                          padding: '4px 16px 6px',
                          fontSize: 10.5,
                          color: 'var(--text-3)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Layers size={11.5} strokeWidth={1.7} />
                        <span>
                          {dict.search.sectionTaxonomy} ({result.taxonomyHits.length})
                        </span>
                      </div>
                      {result.taxonomyHits.map((th) => {
                        runningIndex += 1;
                        const myIdx = runningIndex;
                        const isSel = myIdx === selectedIdx;
                        const node = th.item.node;
                        const accent = resolveReadableAccent(node.color, theme);
                        const pathText = getNodePathString(node, catalog.nodesById, locale);

                        return (
                          <button
                            key={th.item.id}
                            ref={(el) => {
                              if (el) itemRefs.current.set(th.item.id, el);
                              else itemRefs.current.delete(th.item.id);
                            }}
                            type="button"
                            onMouseEnter={() => setSelectedIdx(myIdx)}
                            onClick={() =>
                              activateItem({ kind: 'taxonomy', key: th.item.id, hit: th })
                            }
                            style={{
                              width: '100%',
                              padding: '8px 16px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              textAlign: 'left',
                              borderLeft: `2px solid ${isSel ? accent : 'transparent'}`,
                              backgroundColor: isSel ? 'var(--surface-hover)' : 'transparent',
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: 500,
                                  color: 'var(--text-1)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <HighlightedText text={getNodeName(node, locale)} query={query} />
                              </div>
                              <div
                                className="t-meta"
                                style={{
                                  fontSize: 10.5,
                                  marginTop: 2,
                                  color: 'var(--text-3)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {pathText}
                              </div>
                            </div>
                            <span
                              className="t-meta"
                              style={{
                                fontSize: 10,
                                color: accent,
                                flexShrink: 0,
                                padding: '2px 7px',
                                border: `1px solid color-mix(in srgb, ${accent} 35%, transparent)`,
                                borderRadius: 'var(--radius-panel)',
                              }}
                            >
                              {dict.nodeKind[node.kind]} · {th.item.cardCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Fine-Grained Concept Card Hits */}
                  {result.cardHits.length > 0 && (
                    <div>
                      <div
                        className="t-meta"
                        style={{
                          padding: '6px 16px 6px',
                          fontSize: 10.5,
                          color: 'var(--text-3)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <FolderTree size={11.5} strokeWidth={1.7} />
                        <span>
                          {dict.search.sectionCards} ({result.cardHits.length})
                        </span>
                      </div>
                      {result.cardHits.map((ch) => {
                        runningIndex += 1;
                        const myIdx = runningIndex;
                        const isSel = myIdx === selectedIdx;
                        const itemKey = `card:${ch.card.id}`;
                        const leaf = catalog.cardNodeById.get(ch.card.id);
                        const accent = resolveReadableAccent(leaf?.color ?? '#3DDC97', theme);

                        return (
                          <button
                            key={itemKey}
                            ref={(el) => {
                              if (el) itemRefs.current.set(itemKey, el);
                              else itemRefs.current.delete(itemKey);
                            }}
                            type="button"
                            onMouseEnter={() => setSelectedIdx(myIdx)}
                            onClick={() => activateItem({ kind: 'card', key: itemKey, hit: ch })}
                            style={{
                              width: '100%',
                              padding: '9px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              textAlign: 'left',
                              borderLeft: `2px solid ${isSel ? accent : 'transparent'}`,
                              backgroundColor: isSel ? 'var(--surface-hover)' : 'transparent',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: 500,
                                  color: 'var(--text-1)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <HighlightedText text={getCardTitle(ch.card, locale)} query={query} />
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                                <span
                                  className="t-meta"
                                  style={{
                                    fontSize: 9.5,
                                    padding: '1px 6px',
                                    borderRadius: 'var(--radius-panel)',
                                    border: '1px solid var(--line)',
                                    color: 'var(--text-3)',
                                  }}
                                >
                                  {getMatchReasonLabel(ch.matchedField, locale)}
                                </span>
                                <span className="t-meta" style={{ fontSize: 10, color: accent }}>
                                  {leaf ? getNodeName(leaf, locale) : ''}
                                </span>
                              </div>
                            </div>
                            {ch.snippet && (
                              <div
                                style={{
                                  fontSize: 12,
                                  color: 'var(--text-2)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <HighlightedText text={ch.snippet} query={query} />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right Live Preview Pane */}
            <div style={{ height: '100%', minHeight: 0, overflowY: 'auto' }}>
              {renderPreviewPane()}
            </div>
          </div>

          {/* Footer Hints */}
          <div
            className="t-meta"
            style={{
              padding: '7px 16px',
              borderTop: '1px solid var(--line)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 10.5,
              color: 'var(--text-3)',
            }}
          >
            <span>{dict.search.footerKeys}</span>
            <span>{dict.search.footerCapabilities}</span>
          </div>
        </>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.search.dialogAria}
      data-ui-interactive="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-modal)',
        backgroundColor: overStarSea
          ? theme === 'dark'
            ? 'rgba(5, 6, 8, 0.24)'
            : 'rgba(242, 239, 231, 0.26)'
          : 'rgba(0, 0, 0, 0.48)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: 10,
        paddingTop: 'calc(var(--titlebar-h) + 26px)',
      }}
    >
      {shell}

      {overStarSea && hasQuery && (
        <div
          className="panel-surface"
          style={{
            padding: '5px 14px',
            fontSize: 12,
            color: 'var(--text-2)',
            borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
            pointerEvents: 'none',
          }}
        >
          {dict.starSea.searchSyncBanner(
            query.trim(),
            result.matchedRootIds.size,
            result.cardHits.length
          )}
        </div>
      )}
    </div>
  );
}
