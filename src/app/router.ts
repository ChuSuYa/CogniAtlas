export type AppView = 'sea' | 'cards' | 'theater' | 'atlas';

export type StageMode = 'sea' | 'domain' | 'focus';

export type StageSceneKind = 'sea' | 'domain';

export interface StageDirective {
  /** Whether the 3D constellation network stays visible & interactive ('sea') or dimmed behind mist ('domain') */
  sceneKind: StageSceneKind;
  /** Whether focus post-processing (8px blur, 40% dim, 30fps throttle, paused fluid inject) is active */
  focused: boolean;
}

export interface RouteState {
  view: AppView;
  /** Active recursive taxonomy node ID (null = Depth-0 Root Galaxy of top-level disciplines) */
  nodeId: string | null;
  /** Optional descendant branch/topic filter active inside the 2D Card Wall view */
  filterNodeId: string | null;
  /** Currently opened concept card in Reading Theater */
  cardId: string | null;
  /** Remember previous view when opening Theater so Esc / Back returns cleanly */
  returnView: 'sea' | 'cards' | 'atlas';
}

export function deriveStageMode(view: AppView, focusMode: boolean): StageMode {
  if (focusMode) return 'focus';
  switch (view) {
    case 'sea':
      return 'sea';
    case 'cards':
      return 'domain';
    case 'theater':
    case 'atlas':
      return 'focus';
  }
}

export type EscapeAction =
  | { type: 'close-directory' }
  | { type: 'close-theater' }
  | { type: 'step-card-filter'; filterNodeId: string | null }
  | { type: 'exit-cards'; nodeId: string | null }
  | { type: 'exit-atlas'; nodeId: string | null }
  | { type: 'ascend-sea'; parentNodeId: string | null }
  | { type: 'noop' };

/**
 * Resolves a single-step upward navigation action for pressing Escape from ANY view or layer,
 * stepping cleanly upward one hierarchy level at a time until arriving at Depth-0 Root Star Sea.
 */
export function resolveEscapeStepUp(
  route: RouteState,
  opts: {
    directoryOpen: boolean;
    effectiveSeaNodeId?: string | null;
    getParentNodeId: (nodeId: string) => string | null;
  }
): EscapeAction {
  if (opts.directoryOpen) {
    return { type: 'close-directory' };
  }

  if (route.view === 'theater') {
    return { type: 'close-theater' };
  }

  if (route.view === 'cards') {
    if (route.filterNodeId && route.filterNodeId !== route.nodeId) {
      const parentId = opts.getParentNodeId(route.filterNodeId);
      const nextFilter = parentId && parentId !== route.nodeId ? parentId : null;
      return { type: 'step-card-filter', filterNodeId: nextFilter };
    }
    return { type: 'exit-cards', nodeId: route.nodeId };
  }

  if (route.view === 'atlas') {
    return { type: 'exit-atlas', nodeId: route.nodeId };
  }

  // Star Sea view: ascend one parent layer until Depth-0 Root Star Sea (null)
  const currentId =
    opts.effectiveSeaNodeId !== undefined ? opts.effectiveSeaNodeId : route.nodeId;
  if (currentId !== null) {
    return { type: 'ascend-sea', parentNodeId: opts.getParentNodeId(currentId) };
  }

  return { type: 'noop' };
}

/**
 * Decouples 3D crystal constellation visibility from focus-mode dimming/throttling so
 * enabling Focus Mode on StarSea softly dims & pauses fluid without vanishing the constellation.
 */
export function deriveStageDirective(view: AppView, focusMode: boolean): StageDirective {
  switch (view) {
    case 'sea':
      return { sceneKind: 'sea', focused: focusMode };
    case 'cards':
      return { sceneKind: 'domain', focused: focusMode };
    case 'theater':
    case 'atlas':
      return { sceneKind: 'domain', focused: true };
  }
}
