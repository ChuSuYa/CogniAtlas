import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ResolvedNode } from '../content/tree';
import { getNodeName, t as getT } from '../app/i18n';
import { useAppStore } from '../app/store';

interface TaxonomyTreeProps {
  rootNode: ResolvedNode;
  nodesById: Map<string, ResolvedNode>;
  accentColor: string;
  activeFilterNodeId: string | null;
  onSelectFilter: (nodeId: string | null) => void;
}

/**
 * Collapsible arbitrary-depth recursive discipline sidebar tree:
 * Renders any number of nested levels (Branch -> Ecosystem -> Stack -> Topic)
 * with exact subtree card counts and instant filtering.
 */
export function TaxonomyTree({
  rootNode,
  nodesById,
  accentColor,
  activeFilterNodeId,
  onSelectFilter,
}: TaxonomyTreeProps) {
  const locale = useAppStore((s) => s.locale);
  const dict = getT(locale);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderBranch = (node: ResolvedNode, relDepth: number) => {
    const children = node.childIds
      .map((id) => nodesById.get(id))
      .filter((n): n is ResolvedNode => Boolean(n));
    const hasChildren = children.length > 0;
    const isCollapsed = collapsed.has(node.id);
    const isActive = activeFilterNodeId === node.id;

    return (
      <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderLeft: `2px solid ${isActive ? accentColor : 'transparent'}`,
            backgroundColor: isActive ? 'var(--surface-hover)' : 'transparent',
            borderRadius: '0 2px 2px 0',
            paddingLeft: 8 + relDepth * 12,
            paddingRight: 8,
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleCollapse(node.id)}
              aria-label={getNodeName(node, locale)}
              style={{
                width: 18,
                height: 24,
                display: 'grid',
                placeItems: 'center',
                color: 'var(--text-3)',
                flexShrink: 0,
              }}
            >
              {isCollapsed ? (
                <ChevronRight size={12} strokeWidth={1.7} />
              ) : (
                <ChevronDown size={12} strokeWidth={1.7} />
              )}
            </button>
          ) : (
            <span style={{ width: 12, flexShrink: 0 }} />
          )}

          <button
            type="button"
            onClick={() => onSelectFilter(node.id)}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '6px 4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              textAlign: 'left',
              color: isActive ? 'var(--text-1)' : relDepth === 0 ? 'var(--text-1)' : 'var(--text-2)',
            }}
          >
            <span
              style={{
                fontSize: relDepth === 0 ? 13 : 12.2,
                fontWeight: isActive || relDepth === 0 ? 500 : 400,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {getNodeName(node, locale)}
            </span>
            <span className="t-mono" style={{ fontSize: 10.5, color: 'var(--text-3)', flexShrink: 0 }}>
              {String(node.subtreeCardIds.length).padStart(2, '0')}
            </span>
          </button>
        </div>

        {hasChildren && !isCollapsed && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {children.map((ch) => renderBranch(ch, relDepth + 1))}
          </div>
        )}
      </div>
    );
  };

  const rootChildren = rootNode.childIds
    .map((id) => nodesById.get(id))
    .filter((n): n is ResolvedNode => Boolean(n));

  return (
    <nav
      aria-label={dict.domain.taxonomyTreeAria}
      className="panel-surface"
      style={{
        width: 276,
        flexShrink: 0,
        padding: '18px 12px',
        alignSelf: 'flex-start',
        position: 'sticky',
        top: 24,
        maxHeight: 'calc(100vh - 120px)',
        overflowY: 'auto',
      }}
    >
      <div className="t-meta" style={{ marginBottom: 12, paddingLeft: 10 }}>
        {dict.domain.taxonomyTreeTitle}
      </div>

      {/* All in active branch */}
      <button
        type="button"
        onClick={() => onSelectFilter(null)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '7px 10px',
          textAlign: 'left',
          borderLeft: `2px solid ${!activeFilterNodeId ? accentColor : 'transparent'}`,
          backgroundColor: !activeFilterNodeId ? 'var(--surface-hover)' : 'transparent',
          color: !activeFilterNodeId ? 'var(--text-1)' : 'var(--text-2)',
          borderRadius: '0 2px 2px 0',
          marginBottom: 8,
        }}
      >
        <span style={{ fontWeight: !activeFilterNodeId ? 600 : 400, fontSize: 13 }}>
          {dict.domain.allInBranch}
        </span>
        <span className="t-mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
          {String(rootNode.subtreeCardIds.length).padStart(2, '0')}
        </span>
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rootChildren.map((ch) => renderBranch(ch, 0))}
      </div>
    </nav>
  );
}
