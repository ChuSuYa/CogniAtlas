import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Compass, LayoutGrid, Layers, X } from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import type { ResolvedNode } from '../content/tree';
import {
  getCardIntuition,
  getCardTitle,
  getNodeName,
  getNodeTagline,
  t as getT,
} from '../app/i18n';
import { useAppStore } from '../app/store';
import { resolveReadableAccent } from '../motion/kit';
import { soundEngine } from '../audio/SoundEngine';

interface AtlasDirectoryProps {
  open: boolean;
  catalog: ContentCatalog;
  initialNodeId?: string | null;
  onClose: () => void;
  onFlyToStarSea: (nodeId: string) => void;
  onOpenCardWall: (nodeId: string) => void;
  onOpenCard: (card: Card) => void;
}

/**
 * Arbitrary-Depth Horizontal Miller-Column Recursive Directory:
 * Seamlessly expands 2, 3, 4, 5, 6+ levels from Macro Discipline -> Branch -> Language/Ecosystem -> Stack -> Fine-Grained Concept Cards!
 */
export function AtlasDirectory({
  open,
  catalog,
  initialNodeId,
  onClose,
  onFlyToStarSea,
  onOpenCardWall,
  onOpenCard,
}: AtlasDirectoryProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const dict = getT(locale);

  const [selectedPath, setSelectedPath] = useState<string[]>(() => {
    const first = catalog.rootNodes[0]?.id;
    return first ? [first] : [];
  });

  const scrollColumnsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (initialNodeId && catalog.nodesById.has(initialNodeId)) {
      setSelectedPath(catalog.nodesById.get(initialNodeId)!.pathIds);
    } else if (selectedPath.length === 0 && catalog.rootNodes[0]) {
      setSelectedPath([catalog.rootNodes[0].id]);
    }
  }, [catalog.nodesById, catalog.rootNodes, initialNodeId, open, selectedPath.length]);

  useEffect(() => {
    const el = scrollColumnsRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [selectedPath]);

  // Build Miller columns dynamically from selectedPath
  const columns = useMemo(() => {
    const cols: Array<{ depth: number; parent: ResolvedNode | null; nodes: ResolvedNode[] }> = [
      { depth: 0, parent: null, nodes: catalog.rootNodes },
    ];

    for (let i = 0; i < selectedPath.length; i++) {
      const node = catalog.nodesById.get(selectedPath[i]);
      if (!node) break;
      const children = node.childIds
        .map((id) => catalog.nodesById.get(id))
        .filter((n): n is ResolvedNode => Boolean(n));
      if (children.length > 0) {
        cols.push({ depth: i + 1, parent: node, nodes: children });
      }
    }
    return cols;
  }, [catalog.nodesById, catalog.rootNodes, selectedPath]);

  const activeNode = useMemo(() => {
    for (let i = selectedPath.length - 1; i >= 0; i--) {
      const n = catalog.nodesById.get(selectedPath[i]);
      if (n) return n;
    }
    return catalog.rootNodes[0] ?? null;
  }, [catalog.nodesById, catalog.rootNodes, selectedPath]);

  const previewCards = useMemo(() => {
    if (!activeNode) return [];
    const direct = catalog.cardsByNodeDirect.get(activeNode.id) ?? [];
    if (direct.length > 0) return direct;
    return catalog.cardsByNodeSubtree.get(activeNode.id) ?? [];
  }, [activeNode, catalog.cardsByNodeDirect, catalog.cardsByNodeSubtree]);

  if (!open || !activeNode) return null;

  const accent = resolveReadableAccent(activeNode.color, theme);

  const handleSelectAtDepth = (depth: number, nodeId: string) => {
    soundEngine.playClick(1);
    setSelectedPath((prev) => [...prev.slice(0, depth), nodeId]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dict.starSea.atlasIndexTitle}
      data-ui-interactive="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-modal)',
        pointerEvents: 'auto',
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '28px 20px',
      }}
    >
      <div
        style={{
          width: 'min(1200px, 95vw)',
          height: 'min(740px, 86vh)',
          backgroundColor: 'var(--surface-solid)',
          border: '1px solid var(--line-strong)',
          borderRadius: 'var(--radius-panel)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '15px 22px',
            borderBottom: '1px solid var(--line)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={15} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: 'var(--text-1)' }}>
                {dict.starSea.atlasIndexTitle}
              </h2>
            </div>
            <div className="t-meta" style={{ marginTop: 3, fontSize: 11 }}>
              {dict.starSea.atlasIndexSubtitle}
            </div>
          </div>

          <button
            type="button"
            className="pill-btn"
            onClick={onClose}
            style={{ height: 30, padding: '0 12px', fontSize: 12 }}
          >
            <X size={13} strokeWidth={1.8} />
            <span>{dict.starSea.atlasIndexClose}</span>
          </button>
        </div>

        {/* Active Recursive Breadcrumb Bar + Direct Star-Sea / Card-Wall Launchers */}
        <div
          style={{
            padding: '9px 22px',
            borderBottom: '1px solid var(--line)',
            backgroundColor: 'var(--surface)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            {selectedPath.map((id, idx) => {
              const n = catalog.nodesById.get(id);
              if (!n) return null;
              const isLast = idx === selectedPath.length - 1;
              return (
                <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {idx > 0 && <ChevronRight size={12} strokeWidth={1.6} style={{ color: 'var(--text-3)' }} />}
                  <button
                    type="button"
                    onClick={() => setSelectedPath((prev) => prev.slice(0, idx + 1))}
                    style={{
                      color: isLast ? accent : 'var(--text-2)',
                      fontWeight: isLast ? 600 : 400,
                    }}
                  >
                    {getNodeName(n, locale)}
                  </button>
                </span>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="pill-btn is-active"
              onClick={() => {
                soundEngine.playClick(3);
                onFlyToStarSea(activeNode.id);
                onClose();
              }}
              style={{ height: 28, padding: '0 12px', fontSize: 12, gap: 6 }}
            >
              <Compass size={12.5} strokeWidth={1.7} />
              <span>{dict.search.previewFlyStarSea}</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playClick(2);
                onOpenCardWall(activeNode.id);
                onClose();
              }}
              style={{ height: 28, padding: '0 12px', fontSize: 12, gap: 6 }}
            >
              <LayoutGrid size={12.5} strokeWidth={1.7} />
              <span>{dict.search.previewOpenCardWall}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Multi-Column Miller Container + Rightmost Fine-Grained Concept List */}
        <div
          ref={scrollColumnsRef}
          style={{
            flex: 1,
            display: 'flex',
            overflowX: 'auto',
            overflowY: 'hidden',
          }}
        >
          {columns.map((col) => {
            const activeIdAtDepth = selectedPath[col.depth] ?? null;
            return (
              <div
                key={`col-${col.depth}-${col.parent?.id ?? 'root'}`}
                style={{
                  width: col.depth === 0 ? 228 : 216,
                  flexShrink: 0,
                  height: '100%',
                  overflowY: 'auto',
                  borderRight: '1px solid var(--line)',
                  padding: '10px 0',
                }}
              >
                <div
                  className="t-meta"
                  style={{
                    padding: '0 14px 8px',
                    fontSize: 10.5,
                    color: 'var(--text-3)',
                  }}
                >
                  {col.nodes[0] ? dict.nodeKind[col.nodes[0].kind] : ''}
                </div>
                {col.nodes.map((node) => {
                  const isSel = node.id === activeIdAtDepth;
                  const colAccent = resolveReadableAccent(node.color, theme);
                  const subCount = node.subtreeCardIds.length;
                  const hasChildren = node.childIds.length > 0;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => handleSelectAtDepth(col.depth, node.id)}
                      style={{
                        width: '100%',
                        padding: '9px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        textAlign: 'left',
                        borderLeft: `2px solid ${isSel ? colAccent : 'transparent'}`,
                        backgroundColor: isSel ? 'var(--surface-hover)' : 'transparent',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: isSel ? 600 : 400,
                          color: isSel ? colAccent : 'var(--text-1)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {getNodeName(node, locale)}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          flexShrink: 0,
                          color: 'var(--text-3)',
                        }}
                      >
                        <span className="t-mono" style={{ fontSize: 10.5 }}>
                          {subCount}
                        </span>
                        {hasChildren && <ChevronRight size={12} strokeWidth={1.6} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Final Pane: Fine-Grained Concept Cards inside activeNode */}
          <div
            style={{
              flex: '1 0 340px',
              minWidth: 340,
              height: '100%',
              overflowY: 'auto',
              padding: '14px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
              <div className="t-meta" style={{ color: accent, fontSize: 10.5 }}>
                {dict.nodeKind[activeNode.kind]} · {dict.starSea.cardsCount(previewCards.length)}
              </div>
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', marginTop: 3 }}>
                {getNodeName(activeNode, locale)}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3, lineHeight: 1.5 }}>
                {getNodeTagline(activeNode, locale)}
              </div>
            </div>

            {previewCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(3);
                    onOpenCard(card);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: 'var(--radius-panel)',
                    border: '1px solid var(--line)',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    backgroundColor: 'var(--surface)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>
                      {getCardTitle(card, locale)}
                    </span>
                    <span className="t-meta" style={{ fontSize: 10, color: accent, flexShrink: 0 }}>
                      {dict.difficulty[card.difficulty]}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-2)' }}>
                    {getCardIntuition(card, locale)}
                  </p>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
