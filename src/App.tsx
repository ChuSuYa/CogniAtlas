import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import taxonomyRaw from '../content/taxonomy.json';
import {
  getCardTitle,
  getNodeName,
  t as getT,
} from './app/i18n';
import { deriveStageDirective, resolveEscapeStepUp } from './app/router';
import { soundEngine } from './audio/SoundEngine';
import { useAppStore, type FlipRect } from './app/store';
import {
  loadContentCatalog,
  parseAndValidateKPack,
  type ContentCatalog,
} from './content/loader';
import type { Card } from './content/schema';
import {
  buildConstellationView,
  getNodeAncestors,
  type ConstellationStarItem,
  type ConstellationView,
} from './content/tree';
import { resolveReadableAccent } from './motion/kit';
import { flushPendingUserData, openTextFileWithDialog } from './native/tauriBridge';
import type { CrystalStarInput } from './stage/Crystals';
import { Stage } from './stage/Stage';
import { OmniSearch } from './ui/OmniSearch';
import { AtlasDirectory } from './ui/AtlasDirectory';
import { Cursor } from './ui/Cursor';
import { DomainView } from './ui/DomainView';
import { Intro } from './ui/Intro';
import { MyAtlas } from './ui/MyAtlas';
import { applyCrystalLabelProjections, StarSea } from './ui/StarSea';
import { Theater } from './ui/Theater';
import { TitleBar, type BreadcrumbItem } from './ui/TitleBar';

const DEFAULT_ACCENT = '#3DDC97';

function buildInitialRootStars(): CrystalStarInput[] {
  return taxonomyRaw.nodes.map((n, index) => ({
    id: n.id,
    index,
    geometryIndex: n.geometryIndex ?? index,
    entityKind: 'node',
    color: n.color ?? DEFAULT_ACCENT,
    populated: true,
    cardCount: 6,
    masteredCount: 0,
  }));
}

function toStageStars(view: ConstellationView): CrystalStarInput[] {
  return view.stars.map((s, index) => ({
    id: s.id,
    index,
    geometryIndex: s.geometryIndex,
    entityKind: s.entityKind,
    color: s.color,
    populated: s.populated,
    cardCount: s.cardCount,
    masteredCount: s.masteredCount,
  }));
}

export function App() {
  const hydrated = useAppStore((s) => s.hydrated);
  const introDone = useAppStore((s) => s.introDone);
  const locale = useAppStore((s) => s.locale);
  const theme = useAppStore((s) => s.theme);
  const themeWipe = useAppStore((s) => s.themeWipe);
  const focusMode = useAppStore((s) => s.focusMode);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const qualityPreference = useAppStore((s) => s.qualityPreference);
  const route = useAppStore((s) => s.route);
  const hoveredStarId = useAppStore((s) => s.hoveredStarId);
  const cursorLabel = useAppStore((s) => s.cursorLabel);
  const searchOpen = useAppStore((s) => s.searchOpen);
  const transitioning = useAppStore((s) => s.transitioning);
  const mastery = useAppStore((s) => s.mastery);
  const recentCardId = useAppStore((s) => s.recentCardId);
  const importedPacks = useAppStore((s) => s.importedPacks);
  const packsRevision = useAppStore((s) => s.packsRevision);

  const hydrate = useAppStore((s) => s.hydrate);
  const completeIntro = useAppStore((s) => s.completeIntro);
  const clearThemeWipe = useAppStore((s) => s.clearThemeWipe);
  const setResolvedQuality = useAppStore((s) => s.setResolvedQuality);
  const setHoveredStarId = useAppStore((s) => s.setHoveredStarId);
  const setSearchOpen = useAppStore((s) => s.setSearchOpen);
  const setTransitioning = useAppStore((s) => s.setTransitioning);
  const goToSea = useAppStore((s) => s.goToSea);
  const openCardWall = useAppStore((s) => s.openCardWall);
  const selectCardWallFilter = useAppStore((s) => s.selectCardWallFilter);
  const openTheater = useAppStore((s) => s.openTheater);
  const closeTheater = useAppStore((s) => s.closeTheater);
  const switchTheaterCard = useAppStore((s) => s.switchTheaterCard);
  const registerImportedPack = useAppStore((s) => s.registerImportedPack);

  const dict = getT(locale);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const labelRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const contentPromiseRef = useRef<Promise<ContentCatalog> | null>(null);
  const lastAppliedConstellationKeyRef = useRef<string>('');
  const pendingDiveNodeIdRef = useRef<string | null | undefined>(undefined);

  const [catalog, setCatalog] = useState<ContentCatalog | null>(null);
  const [importToast, setImportToast] = useState<string | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [highlightedStarIds, setHighlightedStarIds] = useState<Set<string> | null>(null);

  const ensureHydratedAndLoaded = useCallback(async () => {
    await hydrate();
    const enabledIds = new Set(
      useAppStore
        .getState()
        .importedPacks.filter((p) => p.enabled)
        .map((p) => p.id)
    );
    const loaded = await loadContentCatalog(enabledIds);
    setCatalog(loaded);
    return loaded;
  }, [hydrate]);

  useEffect(() => {
    if (!contentPromiseRef.current) {
      contentPromiseRef.current = ensureHydratedAndLoaded();
    }
  }, [ensureHydratedAndLoaded]);

  useEffect(() => {
    if (!hydrated || packsRevision === 0) return;
    const enabledIds = new Set(
      importedPacks.filter((p) => p.enabled).map((p) => p.id)
    );
    void loadContentCatalog(enabledIds).then((loaded) => {
      setCatalog(loaded);
    });
  }, [hydrated, importedPacks, packsRevision]);

  useEffect(() => {
    const onBeforeUnload = () => {
      void flushPendingUserData();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const st = useAppStore.getState();
      if (!st.introDone) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!st.searchOpen);
        return;
      }
      if (e.key === '/' && !st.searchOpen) {
        const target = e.target as HTMLElement | null;
        const inEditable =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable);
        if (!inEditable) {
          e.preventDefault();
          setSearchOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSearchOpen]);

  // Compute active recursive Star-Sea Constellation (stars + cross-node semantic knowledge links)
  const constellation = useMemo<ConstellationView | null>(() => {
    if (!catalog) return null;
    return buildConstellationView(route.nodeId, catalog.tree, catalog.cardsById, mastery);
  }, [catalog, mastery, route.nodeId]);

  const constellationRef = useRef<ConstellationView | null>(null);
  useEffect(() => {
    constellationRef.current = constellation;
  }, [constellation]);

  // Push constellation changes to WebGL Stage whenever catalog loads, nodeId changes outside animated dive, or mastery updates
  useEffect(() => {
    if (!constellation || !stageRef.current || transitioning === 'diving') return;
    const key = `${constellation.parentNode?.id ?? 'root'}:${constellation.stars
      .map((s) => `${s.id}:${s.masteredCount}`)
      .join(',')}`;
    if (lastAppliedConstellationKeyRef.current === key) return;
    lastAppliedConstellationKeyRef.current = key;
    stageRef.current.setConstellation(toStageStars(constellation));
  }, [constellation, transitioning]);

  const handleOpenCard = useCallback(
    (card: Card, flipRect: FlipRect | null = null) => {
      const leaf = catalog?.cardNodeById.get(card.id);
      openTheater(card.id, leaf?.id ?? null, flipRect);
    },
    [catalog, openTheater]
  );

  // Silky 3D Dive-In or Ascend-Out between arbitrary depths of the Star-Sea Knowledge Network
  const handleDiveToNode = useCallback(
    (targetNodeId: string | null, clickedStarId: string | null = null) => {
      const state = useAppStore.getState();
      if (!catalog) return;
      if (
        state.route.view === 'sea' &&
        state.route.nodeId === targetNodeId &&
        state.transitioning === null
      ) {
        return;
      }

      stageRef.current?.setHighlightedStars(null, null);

      const targetNode = targetNodeId ? catalog.nodesById.get(targetNodeId) : null;
      const targetColor = targetNode?.color ?? DEFAULT_ACCENT;

      // If currently in Card Wall / Theater / Atlas, jump cleanly back into Star Sea at targetNodeId
      if (state.route.view !== 'sea' || !stageRef.current) {
        pendingDiveNodeIdRef.current = undefined;
        const nextView = buildConstellationView(
          targetNodeId,
          catalog.tree,
          catalog.cardsById,
          state.mastery
        );
        stageRef.current?.setConstellation(toStageStars(nextView));
        lastAppliedConstellationKeyRef.current = `${nextView.parentNode?.id ?? 'root'}:${nextView.stars
          .map((s) => `${s.id}:${s.masteredCount}`)
          .join(',')}`;

        if (state.route.view === 'cards' && stageRef.current) {
          setTransitioning('exiting-cards');
          goToSea(targetNodeId);
          stageRef.current.playExitCardWall(() => setTransitioning(null));
        } else {
          setTransitioning(null);
          goToSea(targetNodeId);
        }
        return;
      }

      const activeEffectiveNodeId =
        pendingDiveNodeIdRef.current !== undefined
          ? pendingDiveNodeIdRef.current
          : state.route.nodeId;
      if (activeEffectiveNodeId === targetNodeId) {
        setTransitioning(null);
        return;
      }

      const effectiveCurNode = activeEffectiveNodeId
        ? catalog.nodesById.get(activeEffectiveNodeId)
        : null;
      const curDepth = effectiveCurNode ? effectiveCurNode.depth + 1 : 0;
      const nextDepth = targetNode ? targetNode.depth + 1 : 0;
      const direction: 'in' | 'out' = nextDepth >= curDepth ? 'in' : 'out';

      pendingDiveNodeIdRef.current = targetNodeId;
      setTransitioning('diving');
      stageRef.current.playConstellationDive(
        clickedStarId ?? targetNodeId,
        direction,
        targetColor,
        () => {
          pendingDiveNodeIdRef.current = undefined;
          const nextView = buildConstellationView(
            targetNodeId,
            catalog.tree,
            catalog.cardsById,
            useAppStore.getState().mastery
          );
          stageRef.current?.setConstellation(toStageStars(nextView));
          lastAppliedConstellationKeyRef.current = `${nextView.parentNode?.id ?? 'root'}:${nextView.stars
            .map((s) => `${s.id}:${s.masteredCount}`)
            .join(',')}`;
          goToSea(targetNodeId);
        },
        () => {
          pendingDiveNodeIdRef.current = undefined;
          setTransitioning(null);
        }
      );
    },
    [catalog, goToSea, setTransitioning]
  );

  // Clicking a 3D Star: if it's a taxonomy branch -> dive into its child constellation; if it's a fine-grained concept star -> open Reading Theater!
  const handleSelectStar = useCallback(
    (star: ConstellationStarItem) => {
      if (!catalog) return;
      if (star.entityKind === 'card') {
        const card = catalog.cardsById.get(star.targetId);
        if (card) handleOpenCard(card, null);
        return;
      }
      handleDiveToNode(star.targetId, star.id);
    },
    [catalog, handleDiveToNode, handleOpenCard]
  );

  const handleOpenCardWall = useCallback(
    (nodeId: string, filterNodeId: string | null = null) => {
      const state = useAppStore.getState();
      if (!catalog || state.transitioning === 'entering-cards') return;
      const node = catalog.nodesById.get(nodeId);
      const accent = node?.color ?? DEFAULT_ACCENT;

      stageRef.current?.setHighlightedStars(null, null);

      if (state.route.view === 'sea' && stageRef.current) {
        setTransitioning('entering-cards');
        stageRef.current.playEnterCardWall(
          accent,
          () => {
            openCardWall(nodeId, filterNodeId);
          },
          () => {
            setTransitioning(null);
          }
        );
      } else {
        setTransitioning(null);
        openCardWall(nodeId, filterNodeId);
      }
    },
    [catalog, openCardWall, setTransitioning]
  );

  const selectStarByIdRef = useRef<(starId: string) => void>(() => {});
  useEffect(() => {
    selectStarByIdRef.current = (starId: string) => {
      const cur = constellationRef.current;
      const found = cur?.stars.find((s) => s.id === starId);
      if (found) handleSelectStar(found);
    };
  }, [handleSelectStar]);

  // Initialize single full-screen WebGL2 Stage once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stage = new Stage(canvas, buildInitialRootStars(), {
      onHoverStar: (starId) => {
        setHoveredStarId(starId);
      },
      onSelectStar: (starId) => {
        selectStarByIdRef.current(starId);
      },
      onProjectLabels: (projections) => {
        applyCrystalLabelProjections(projections, labelRefs.current);
      },
      onQualityResolved: (tier) => {
        setResolvedQuality(tier);
      },
    });
    stageRef.current = stage;

    const current = useAppStore.getState();
    stage.setTheme(current.theme === 'light');
    stage.setReducedMotion(current.reducedMotion);
    stage.setQualityPreference(current.qualityPreference);

    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, [setHoveredStarId, setResolvedQuality]);

  useEffect(() => {
    stageRef.current?.setTheme(theme === 'light');
  }, [theme]);

  useEffect(() => {
    stageRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    stageRef.current?.setQualityPreference(qualityPreference);
  }, [qualityPreference]);

  const activeNode = useMemo(() => {
    if (!catalog || !route.nodeId) return null;
    return catalog.nodesById.get(route.nodeId) ?? null;
  }, [catalog, route.nodeId]);

  const activeCard = useMemo(() => {
    if (!catalog || !route.cardId) return null;
    return catalog.cardsById.get(route.cardId) ?? null;
  }, [catalog, route.cardId]);

  const theaterLeafNode = useMemo(() => {
    if (!catalog || !activeCard) return null;
    return catalog.cardNodeById.get(activeCard.id) ?? catalog.rootNodes[0] ?? null;
  }, [activeCard, catalog]);

  const activeAccent = useMemo(() => {
    if (route.view === 'theater') {
      return theaterLeafNode?.color ?? DEFAULT_ACCENT;
    }
    if (route.view === 'cards') {
      const fNode = route.filterNodeId ? catalog?.nodesById.get(route.filterNodeId) : null;
      return fNode?.color ?? activeNode?.color ?? DEFAULT_ACCENT;
    }
    if (route.view === 'sea') {
      if (hoveredStarId && constellation) {
        const hs = constellation.stars.find((s) => s.id === hoveredStarId);
        if (hs) return hs.color;
      }
      return activeNode?.color ?? DEFAULT_ACCENT;
    }
    return DEFAULT_ACCENT;
  }, [activeNode, catalog, constellation, hoveredStarId, route.filterNodeId, route.view, theaterLeafNode]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--accent',
      resolveReadableAccent(activeAccent, theme)
    );
  }, [activeAccent, theme]);

  useEffect(() => {
    if (!stageRef.current || transitioning) return;
    const directive = deriveStageDirective(route.view, focusMode);
    stageRef.current.setDirective(directive, activeAccent);
  }, [activeAccent, focusMode, route.view, transitioning]);

  const handleKeyboardFocusStar = useCallback(
    (starId: string | null) => {
      setHoveredStarId(starId);
      stageRef.current?.focusCrystalByStarId(starId);
    },
    [setHoveredStarId]
  );

  const handleLiveSearchMatches = useCallback(
    (
      query: string,
      ids: Set<string> | null,
      _rootCount: number,
      accentColor: string | null,
      _cardCount: number
    ) => {
      const active = query.trim().length > 0 && ids ? ids : null;
      setHighlightedStarIds(active);
      stageRef.current?.setHighlightedStars(active, active ? accentColor : null);
    },
    []
  );

  const handleImportPack = useCallback(async (): Promise<string | null> => {
    const curDict = getT(useAppStore.getState().locale);
    const picked = await openTextFileWithDialog(curDict.importDialog.title, ['json']);
    if (!picked) return null;

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(picked.content);
    } catch {
      const err = curDict.importDialog.invalidJson;
      setImportToast(err);
      return err;
    }

    const validated = parseAndValidateKPack(parsedJson);
    if (!validated.ok) {
      setImportToast(validated.error);
      return validated.error;
    }

    const pack = validated.pack;
    await registerImportedPack(
      {
        id: pack.id,
        name: pack.name,
        enabled: true,
        cardCount: pack.cards.length,
        importedAt: new Date().toISOString().slice(0, 10),
      },
      picked.content
    );

    const msg = curDict.importDialog.importedOk(pack.name, pack.cards.length);
    setImportToast(msg);
    return msg;
  }, [registerImportedPack]);

  // Universal single-step Escape ascension: press Esc from ANY layer/view to step up one level until Depth-0 Root Star Sea
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const st = useAppStore.getState();
      if (!st.introDone || st.searchOpen || !catalog) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        e.preventDefault();
        target.blur();
        return;
      }

      const action = resolveEscapeStepUp(st.route, {
        directoryOpen,
        effectiveSeaNodeId:
          pendingDiveNodeIdRef.current !== undefined
            ? pendingDiveNodeIdRef.current
            : st.route.nodeId,
        getParentNodeId: (nodeId) => catalog.nodesById.get(nodeId)?.parentId ?? null,
      });

      if (action.type === 'noop') return;
      e.preventDefault();
      soundEngine.playClick(0);

      switch (action.type) {
        case 'close-directory':
          setDirectoryOpen(false);
          break;
        case 'close-theater':
          closeTheater();
          break;
        case 'step-card-filter':
          selectCardWallFilter(action.filterNodeId);
          break;
        case 'exit-cards':
        case 'exit-atlas':
          handleDiveToNode(action.nodeId);
          break;
        case 'ascend-sea':
          handleDiveToNode(action.parentNodeId);
          break;
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [catalog, closeTheater, directoryOpen, handleDiveToNode, selectCardWallFilter]);

  useEffect(() => {
    if (!importToast) return;
    const timer = setTimeout(() => setImportToast(null), 4000);
    return () => clearTimeout(timer);
  }, [importToast]);

  const handleSwitchTheaterCard = useCallback(
    (card: Card) => {
      const leaf = catalog?.cardNodeById.get(card.id);
      switchTheaterCard(card.id, leaf?.id ?? null);
    },
    [catalog, switchTheaterCard]
  );

  const handleIntroProgress = useCallback((gather: number, disperse: number, done: boolean) => {
    stageRef.current?.setIntroProgress(gather, disperse, done);
  }, []);

  const handlePrecompileStage = useCallback(() => {
    stageRef.current?.precompile();
  }, []);

  const handleEnsureContentLoaded = useCallback(async () => {
    if (contentPromiseRef.current) {
      await contentPromiseRef.current;
    } else {
      await ensureHydratedAndLoaded();
    }
  }, [ensureHydratedAndLoaded]);

  // Dynamic Arbitrary-Depth Single-Language Breadcrumbs in TitleBar
  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    if (!catalog) return [{ label: dict.nav.starSea }];

    if (route.view === 'atlas') {
      return [
        { label: dict.nav.starSea, onClick: () => handleDiveToNode(null) },
        { label: dict.nav.myAtlas },
      ];
    }

    if (route.view === 'sea') {
      if (!activeNode) return [{ label: dict.nav.starSea }];
      const ancs = getNodeAncestors(activeNode.id, catalog.nodesById);
      return [
        { label: dict.nav.starSea, onClick: () => handleDiveToNode(null) },
        ...ancs.map((anc, idx) => ({
          label: getNodeName(anc, locale),
          onClick: idx < ancs.length - 1 ? () => handleDiveToNode(anc.id) : undefined,
        })),
      ];
    }

    if (route.view === 'cards' && activeNode) {
      const targetId = route.filterNodeId ?? activeNode.id;
      const ancs = getNodeAncestors(targetId, catalog.nodesById);
      return [
        { label: dict.nav.starSea, onClick: () => handleDiveToNode(null) },
        ...ancs.map((anc, idx) => ({
          label: getNodeName(anc, locale),
          onClick:
            idx < ancs.length - 1
              ? () => {
                  if (anc.id === activeNode.id) selectCardWallFilter(null);
                  else if (anc.pathIds.includes(activeNode.id)) selectCardWallFilter(anc.id);
                  else handleDiveToNode(anc.id);
                }
              : undefined,
        })),
      ];
    }

    if (route.view === 'theater' && activeCard && theaterLeafNode) {
      const ancs = getNodeAncestors(theaterLeafNode.id, catalog.nodesById);
      const compactAncs = ancs.length > 3 ? [ancs[0], ancs[ancs.length - 1]] : ancs;
      return [
        { label: dict.nav.starSea, onClick: () => handleDiveToNode(null) },
        ...compactAncs.map((anc) => ({
          label: getNodeName(anc, locale),
          onClick: () => handleDiveToNode(anc.id),
        })),
        { label: getCardTitle(activeCard, locale) },
      ];
    }

    return [{ label: dict.nav.starSea }];
  }, [
    activeCard,
    activeNode,
    catalog,
    dict.nav.myAtlas,
    dict.nav.starSea,
    handleDiveToNode,
    locale,
    route.filterNodeId,
    route.view,
    selectCardWallFilter,
    theaterLeafNode,
  ]);

  const recentCard = useMemo(() => {
    if (!catalog || !recentCardId) return null;
    return catalog.cardsById.get(recentCardId) ?? null;
  }, [catalog, recentCardId]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <canvas
        ref={canvasRef}
        aria-label={dict.stageAria}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 'var(--z-stage)',
          display: 'block',
        }}
      />

      {introDone && (
        <TitleBar breadcrumbs={breadcrumbs} onNavigateSea={() => handleDiveToNode(null)} />
      )}

      {!introDone && (
        <Intro
          onProgress={handleIntroProgress}
          onPrecompileStage={handlePrecompileStage}
          onEnsureContentLoaded={handleEnsureContentLoaded}
          onComplete={completeIntro}
          reducedMotion={reducedMotion}
        />
      )}

      {introDone && catalog && constellation && (
        <>
          {route.view === 'sea' && (
            <StarSea
              catalog={catalog}
              constellation={constellation}
              recentCard={recentCard}
              highlightedStarIds={highlightedStarIds}
              labelRefs={labelRefs}
              directoryOpen={directoryOpen}
              onOpenDirectory={() => setDirectoryOpen(true)}
              onSelectStar={handleSelectStar}
              onDiveToNode={(nodeId) => handleDiveToNode(nodeId)}
              onOpenCardWall={handleOpenCardWall}
              onResumeCard={(card) => handleOpenCard(card, null)}
              onKeyboardFocusStar={handleKeyboardFocusStar}
            />
          )}

          {route.view === 'cards' && activeNode && (
            <DomainView
              node={activeNode}
              catalog={catalog}
              onBackToStarSea={(nodeId) => handleDiveToNode(nodeId)}
              onOpenCard={handleOpenCard}
              onImportPack={() => {
                void handleImportPack();
              }}
            />
          )}

          {route.view === 'theater' && activeCard && theaterLeafNode && (
            <Theater
              card={activeCard}
              leafNode={theaterLeafNode}
              catalog={catalog}
              onClose={closeTheater}
              onSwitchCard={handleSwitchTheaterCard}
              onFlyToNode={(nodeId) => handleDiveToNode(nodeId)}
            />
          )}

          {route.view === 'atlas' && (
            <MyAtlas
              catalog={catalog}
              onImportPack={handleImportPack}
              onOpenCard={(card) => handleOpenCard(card, null)}
            />
          )}

          {/* Full Recursive Multi-Column Directory Modal */}
          <AtlasDirectory
            open={directoryOpen}
            catalog={catalog}
            initialNodeId={route.nodeId}
            onClose={() => setDirectoryOpen(false)}
            onFlyToStarSea={(nodeId) => handleDiveToNode(nodeId)}
            onOpenCardWall={(nodeId) => handleOpenCardWall(nodeId, null)}
            onOpenCard={(card) => handleOpenCard(card, null)}
          />

          {/* Summonable Floating Global Recursive Omni-Search (triggered via TitleBar pill, Ctrl+K, or `/`) */}
          <OmniSearch
            open={searchOpen}
            overStarSea={route.view === 'sea'}
            catalog={catalog}
            onClose={() => setSearchOpen(false)}
            onSelectCard={(card) => handleOpenCard(card, null)}
            onFlyToNode={(nodeId) => handleDiveToNode(nodeId)}
            onOpenCardWall={(nodeId) => handleOpenCardWall(nodeId, null)}
            onLiveMatchesChange={handleLiveSearchMatches}
          />
        </>
      )}

      {importToast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 'var(--z-modal)',
            background: 'var(--surface-solid)',
            border: '1px solid var(--accent)',
            borderRadius: 'var(--radius-panel)',
            padding: '10px 16px',
            fontSize: 13,
            color: 'var(--text-1)',
          }}
        >
          {importToast}
        </div>
      )}

      <Cursor
        enabled={!focusMode}
        reducedMotion={reducedMotion}
        externalLabel={cursorLabel}
        openLabel={dict.cursor.open}
        routeKey={`${route.view}:${route.nodeId ?? ''}:${route.cardId ?? ''}:${searchOpen ? 'search' : ''}:${directoryOpen ? 'dir' : ''}:${introDone ? '1' : '0'}:${locale}`}
      />

      {themeWipe && (
        <div
          key={themeWipe.id}
          className="theme-wipe-overlay"
          style={
            {
              backgroundColor: themeWipe.targetColor,
              '--wipe-x': `${themeWipe.x}px`,
              '--wipe-y': `${themeWipe.y}px`,
            } as React.CSSProperties
          }
          onAnimationEnd={clearThemeWipe}
        />
      )}
    </div>
  );
}
