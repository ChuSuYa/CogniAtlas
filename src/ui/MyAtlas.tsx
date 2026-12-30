import { useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  ArrowUpRight,
  Bookmark,
  Download,
  FileText,
  FolderUp,
  HardDriveDownload,
  HardDriveUpload,
  Power,
  Trash2,
} from 'lucide-react';
import type { Card } from '../content/schema';
import type { ContentCatalog } from '../content/loader';
import {
  getCardIntuition,
  getCardTitle,
  getNodePathString,
  getPackName,
  t as getT,
} from '../app/i18n';
import { useAppStore, type PersistedUserData } from '../app/store';
import type { QualityPreference } from '../app/quality';
import { resolveReadableAccent } from '../motion/kit';
import { openTextFileWithDialog, saveTextFileWithDialog } from '../native/tauriBridge';
import { soundEngine } from '../audio/SoundEngine';

interface MyAtlasProps {
  catalog: ContentCatalog;
  onImportPack: () => Promise<string | null>;
  onOpenCard: (card: Card) => void;
}

/**
 * Personal Knowledge Library Dashboard (pure reference utility — zero gamification):
 * - Saved Bookmarks for quick re-lookup
 * - Personal Notes index across all concepts
 * - Official & Custom Knowledge Packs management
 * - Local Data Backup / Restore & WebGL Graphics Quality settings
 */
export function MyAtlas({ catalog, onImportPack, onOpenCard }: MyAtlasProps) {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const reducedMotionOverride = useAppStore((s) => s.reducedMotionOverride);
  const qualityPreference = useAppStore((s) => s.qualityPreference);
  const resolvedQuality = useAppStore((s) => s.resolvedQuality);
  const favorites = useAppStore((s) => s.favorites);
  const notes = useAppStore((s) => s.notes);
  const importedPacks = useAppStore((s) => s.importedPacks);

  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const togglePackEnabled = useAppStore((s) => s.togglePackEnabled);
  const deleteImportedPack = useAppStore((s) => s.deleteImportedPack);
  const getPersistedSnapshot = useAppStore((s) => s.getPersistedSnapshot);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const setQualityPreference = useAppStore((s) => s.setQualityPreference);
  const setReducedMotionOverride = useAppStore((s) => s.setReducedMotionOverride);

  const dict = getT(locale);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = scrollWrapRef.current;
    const content = scrollContentRef.current;
    if (!wrapper || !content || reducedMotion) return;
    const lenis = new Lenis({ wrapper, content, lerp: 0.09, smoothWheel: true });
    let rafId = 0;
    const raf = (t: number) => {
      lenis.raf(t);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [reducedMotion]);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const favoriteCards = useMemo(() => {
    return favorites
      .map((id) => catalog.cardsById.get(id))
      .filter((c): c is Card => Boolean(c));
  }, [catalog.cardsById, favorites]);

  const notedEntries = useMemo(() => {
    return Object.entries(notes)
      .filter(([, text]) => text.trim().length > 0)
      .map(([id, text]) => {
        const card = catalog.cardsById.get(id);
        return card ? { card, text } : null;
      })
      .filter((entry): entry is { card: Card; text: string } => Boolean(entry));
  }, [catalog.cardsById, notes]);

  const handleExportSamplePack = async () => {
    const samplePack = catalog.officialPacks[0];
    if (!samplePack) return;
    const res = await saveTextFileWithDialog(
      JSON.stringify(samplePack, null, 2),
      `${samplePack.id}.kpack.json`,
      dict.atlas.packsTitle,
      ['json']
    );
    if (res.saved) notify(dict.atlas.exportSampleDone(getPackName(samplePack, locale)));
  };

  const handleBackupData = async () => {
    const snap = getPersistedSnapshot();
    const today = new Date().toISOString().slice(0, 10);
    const res = await saveTextFileWithDialog(
      JSON.stringify(snap, null, 2),
      `cogniatlas-backup-${today}.json`,
      dict.atlas.backupData,
      ['json']
    );
    if (res.saved) notify(dict.atlas.backupDone);
  };

  const handleRestoreData = async () => {
    const picked = await openTextFileWithDialog(dict.atlas.restoreData, ['json']);
    if (!picked) return;
    try {
      const parsed = JSON.parse(picked.content) as PersistedUserData;
      if (parsed.version !== 1 || typeof parsed.mastery !== 'object') {
        notify(dict.atlas.restoreInvalid);
        return;
      }
      restoreSnapshot(parsed);
      notify(dict.atlas.restoreDone);
    } catch {
      notify(dict.atlas.restoreFailed);
    }
  };

  const isZh = locale === 'zh';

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
          padding: '32px var(--page-margin) 104px',
          display: 'flex',
          flexDirection: 'column',
          gap: 28,
        }}
      >
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div className="t-meta">{dict.atlas.kicker}</div>
            <h1 className="t-h1" style={{ margin: '6px 0 0', fontSize: 'clamp(30px, 3vw, 42px)' }}>
              {dict.atlas.title}
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 28, alignItems: 'baseline' }}>
            <div>
              <div className="t-meta">{isZh ? '收录知识点' : 'Total Concepts'}</div>
              <div className="t-mono" style={{ fontSize: 26, fontWeight: 500, color: 'var(--accent)' }}>
                {catalog.cards.length}
              </div>
            </div>
            <div>
              <div className="t-meta">{isZh ? '已收藏' : 'Bookmarks'}</div>
              <div className="t-mono" style={{ fontSize: 26, fontWeight: 400, color: 'var(--text-1)' }}>
                {favoriteCards.length}
              </div>
            </div>
            <div>
              <div className="t-meta">{isZh ? '个人笔记' : 'Notes'}</div>
              <div className="t-mono" style={{ fontSize: 26, fontWeight: 400, color: 'var(--text-1)' }}>
                {notedEntries.length}
              </div>
            </div>
          </div>
        </header>

        {statusNotice && (
          <div
            className="panel-surface"
            style={{
              padding: '10px 16px',
              borderLeft: '2px solid var(--accent)',
              fontSize: 13,
              color: 'var(--text-1)',
            }}
          >
            {statusNotice}
          </div>
        )}

        {/* Row 1: Saved Bookmarks + Personal Notes */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: 'var(--gutter)',
            alignItems: 'stretch',
          }}
        >
          {/* Saved Bookmarks */}
          <section
            className="panel-surface"
            style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                className="t-meta"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-1)' }}
              >
                <Bookmark size={13} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
                <span>{isZh ? '我的收藏' : 'Saved Bookmarks'}</span>
              </span>
              <span className="t-mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                {favoriteCards.length}
              </span>
            </div>

            {favoriteCards.length === 0 ? (
              <div style={{ padding: '28px 12px', fontSize: 13, color: 'var(--text-3)', lineHeight: 1.65 }}>
                {isZh
                  ? '暂无收藏词条。在任意知识点详情页点击「收藏此卡片」，即可归档到这里方便随时回查。'
                  : 'No bookmarked concepts yet. Click Bookmark on any concept page to keep it handy here.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {favoriteCards.map((card) => {
                  const leaf = catalog.cardNodeById.get(card.id);
                  const accent = resolveReadableAccent(leaf?.color ?? '#3DDC97', theme);
                  return (
                    <div
                      key={card.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-panel)',
                        border: '1px solid var(--line)',
                        backgroundColor: 'var(--surface)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick(2);
                          onOpenCard(card);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                        }}
                      >
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>
                          {getCardTitle(card, locale)}
                        </span>
                        <span
                          className="t-meta"
                          style={{
                            fontSize: 10.5,
                            color: accent,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {leaf ? getNodePathString(leaf, catalog.nodesById, locale) : ''}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: 'var(--text-2)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {getCardIntuition(card, locale)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(card.id)}
                        title={isZh ? '取消收藏' : 'Remove bookmark'}
                        style={{ padding: 6, color: 'var(--text-3)', flexShrink: 0 }}
                      >
                        <Trash2 size={13} strokeWidth={1.6} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Personal Notes */}
          <section
            className="panel-surface"
            style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                className="t-meta"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-1)' }}
              >
                <FileText size={13} strokeWidth={1.7} style={{ color: 'var(--accent)' }} />
                <span>{isZh ? '个人笔记索引' : 'Personal Notes'}</span>
              </span>
              <span className="t-mono" style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                {notedEntries.length}
              </span>
            </div>

            {notedEntries.length === 0 ? (
              <div style={{ padding: '28px 12px', fontSize: 13, color: 'var(--text-3)', lineHeight: 1.65 }}>
                {isZh
                  ? '暂无个人笔记。在任意知识点详情页右侧写下你的理解或项目关联，会自动保存在本地并汇总在此。'
                  : 'No personal notes yet. Write thoughts or project links in any concept page to index them here.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {notedEntries.map(({ card, text }) => {
                  const leaf = catalog.cardNodeById.get(card.id);
                  const accent = resolveReadableAccent(leaf?.color ?? '#3DDC97', theme);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick(2);
                        onOpenCard(card);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-panel)',
                        border: '1px solid var(--line)',
                        borderLeft: `2px solid ${accent}`,
                        backgroundColor: 'var(--surface)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>
                          {getCardTitle(card, locale)}
                        </span>
                        <ArrowUpRight size={13} strokeWidth={1.6} style={{ color: accent, flexShrink: 0 }} />
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: 'var(--text-2)',
                          lineHeight: 1.55,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {text}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Row 2: Knowledge Packs + Backup & Graphics */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: 'var(--gutter)',
          }}
        >
          <section className="panel-surface" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '4px 10px',
              }}
            >
              <span className="t-meta">{dict.atlas.packsTitle}</span>
              <span className="t-mono" style={{ fontSize: 11.5, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                {dict.atlas.packsSummary(catalog.officialPacks.length, importedPacks.length)}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="pill-btn is-active"
                onClick={async () => {
                  const res = await onImportPack();
                  if (res) notify(res);
                }}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <FolderUp size={13} strokeWidth={1.6} />
                <span>{dict.atlas.importPack}</span>
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => void handleExportSamplePack()}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Download size={13} strokeWidth={1.6} />
                <span>{dict.atlas.exportSample}</span>
              </button>
            </div>

            {importedPacks.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-3)', paddingTop: 4 }}>
                {dict.atlas.packsDefaultNote(catalog.officialPacks.length, catalog.cards.length)}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {importedPacks.map((pack) => (
                  <div
                    key={pack.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-panel)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, color: pack.enabled ? 'var(--text-1)' : 'var(--text-3)' }}>
                        {pack.name}
                      </div>
                      <div className="t-mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
                        {dict.atlas.packCardsStatus(pack.cardCount, pack.enabled)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => togglePackEnabled(pack.id)}
                        title={pack.enabled ? dict.atlas.disablePack : dict.atlas.enablePack}
                        style={{ padding: 6, color: pack.enabled ? 'var(--accent)' : 'var(--text-3)' }}
                      >
                        <Power size={13} strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteImportedPack(pack.id)}
                        title={dict.atlas.removePack}
                        style={{ padding: 6, color: 'var(--text-3)' }}
                      >
                        <Trash2 size={13} strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel-surface" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="t-meta">{dict.atlas.dataGraphicsTitle}</div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="pill-btn"
                onClick={() => void handleBackupData()}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <HardDriveDownload size={13} strokeWidth={1.6} />
                <span>{dict.atlas.backupData}</span>
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => void handleRestoreData()}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <HardDriveUpload size={13} strokeWidth={1.6} />
                <span>{dict.atlas.restoreData}</span>
              </button>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="t-meta">{dict.atlas.qualityLabel}</span>
                <span className="t-mono" style={{ fontSize: 11, color: 'var(--accent)' }}>
                  {dict.atlas.qualityCurrent(dict.atlas.qualityTiers[resolvedQuality])}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {(['auto', 'high', 'balanced', 'low'] as QualityPreference[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`pill-btn ${qualityPreference === q ? 'is-active' : ''}`}
                    onClick={() => setQualityPreference(q)}
                    style={{ height: 28, padding: 0, justifyContent: 'center', fontSize: 11.5 }}
                  >
                    {dict.atlas.qualityOptions[q]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className="t-meta">{dict.atlas.reducedMotionLabel}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {(
                  [
                    [null, dict.atlas.reducedMotionFollow],
                    [true, dict.atlas.reducedMotionOn],
                    [false, dict.atlas.reducedMotionOff],
                  ] as Array<[boolean | null, string]>
                ).map(([val, label]) => (
                  <button
                    key={String(val)}
                    type="button"
                    className={`pill-btn ${reducedMotionOverride === val ? 'is-active' : ''}`}
                    onClick={() => setReducedMotionOverride(val)}
                    style={{ height: 28, padding: 0, justifyContent: 'center', fontSize: 11.5 }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
