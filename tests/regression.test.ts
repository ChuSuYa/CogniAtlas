import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveStageDirective, resolveEscapeStepUp, type RouteState } from '../src/app/router';
import { TaxonomySchema } from '../src/content/schema';
import { buildResolvedTreeIndex } from '../src/content/tree';
import { contrastRatioHex, createMotionTheme, resolveReadableAccent } from '../src/motion/kit';
import { useAppStore } from '../src/app/store';

const ROOT = path.resolve(process.cwd());
const taxonomy = TaxonomySchema.parse(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'taxonomy.json'), 'utf8'))
);
const tree = buildResolvedTreeIndex(taxonomy.nodes, []);

describe('Audit regression checks', () => {
  it('keeps StarSea constellation visible when Focus Mode is toggled on sea view and decouples cards/theater/atlas', () => {
    expect(deriveStageDirective('sea', false)).toEqual({ sceneKind: 'sea', focused: false });
    expect(deriveStageDirective('sea', true)).toEqual({ sceneKind: 'sea', focused: true });
    expect(deriveStageDirective('cards', true)).toEqual({ sceneKind: 'domain', focused: true });
    expect(deriveStageDirective('theater', false)).toEqual({ sceneKind: 'domain', focused: true });
    expect(deriveStageDirective('atlas', false)).toEqual({ sceneKind: 'domain', focused: true });
  });

  it('guarantees >= 4.5:1 WCAG contrast on warm archival paper for all recursive taxonomy node accents in light theme', () => {
    const uniqueColors = new Set(tree.allNodes.map((n) => n.color));
    for (const color of uniqueColors) {
      const darkAccent = resolveReadableAccent(color, 'dark');
      expect(darkAccent).toBe(color);

      const lightAccent = resolveReadableAccent(color, 'light');
      const ratioPaper = contrastRatioHex(lightAccent, '#F2EFE7');
      const ratioPanel = contrastRatioHex(lightAccent, '#FAF8F3');
      const ratioCanvas = contrastRatioHex(lightAccent, '#F7F5EF');

      expect(
        ratioPaper,
        `Accent ${lightAccent} contrast on #F2EFE7 is too low (${ratioPaper.toFixed(2)})`
      ).toBeGreaterThanOrEqual(4.5);
      expect(ratioPanel).toBeGreaterThanOrEqual(4.5);
      expect(ratioCanvas).toBeGreaterThanOrEqual(4.5);

      const motionTheme = createMotionTheme('light', color);
      expect(motionTheme.accent).toBe(lightAccent);
    }
  });

  it('reverts previous preset familiar marks when switching or clearing presets without touching mastered cards', () => {
    useAppStore.setState({
      preset: 'none',
      presetCardIds: [],
      mastery: { 'be-01': 'mastered' },
    });

    useAppStore.getState().applyPreset('backend', ['be-01', 'be-02', 'be-03']);
    expect(useAppStore.getState().mastery['be-01']).toBe('mastered');
    expect(useAppStore.getState().mastery['be-02']).toBe('familiar');
    expect(useAppStore.getState().mastery['be-03']).toBe('familiar');

    useAppStore.getState().applyPreset('frontend', ['fe-01', 'fe-02']);
    expect(useAppStore.getState().mastery['be-01']).toBe('mastered');
    expect(useAppStore.getState().mastery['be-02']).toBeUndefined();
    expect(useAppStore.getState().mastery['be-03']).toBeUndefined();
    expect(useAppStore.getState().mastery['fe-01']).toBe('familiar');
    expect(useAppStore.getState().mastery['fe-02']).toBe('familiar');

    useAppStore.getState().applyPreset('none', []);
    expect(useAppStore.getState().mastery['be-01']).toBe('mastered');
    expect(useAppStore.getState().mastery['fe-01']).toBeUndefined();
    expect(useAppStore.getState().mastery['fe-02']).toBeUndefined();
    expect(useAppStore.getState().presetCardIds).toEqual([]);
  });

  it('switches locale cleanly between zh and en in app store', () => {
    useAppStore.getState().setLocale('en');
    expect(useAppStore.getState().locale).toBe('en');
    useAppStore.getState().toggleLocale();
    expect(useAppStore.getState().locale).toBe('zh');
  });

  it('steps up exactly one hierarchy level per Escape key from any view all the way back to Depth-0 Root Star Sea', () => {
    const getParent = (id: string) => tree.nodesById.get(id)?.parentId ?? null;

    // 1. Directory modal open -> closes directory first
    const baseSea: RouteState = {
      view: 'sea',
      nodeId: 'cs-java-spring',
      filterNodeId: null,
      cardId: null,
      returnView: 'sea',
    };
    expect(resolveEscapeStepUp(baseSea, { directoryOpen: true, getParentNodeId: getParent })).toEqual({
      type: 'close-directory',
    });

    // 2. Reading Theater -> returns to previous layer
    const theaterRoute: RouteState = {
      view: 'theater',
      nodeId: 'cs-java-spring',
      filterNodeId: null,
      cardId: 'sp-auto-config',
      returnView: 'sea',
    };
    expect(resolveEscapeStepUp(theaterRoute, { directoryOpen: false, getParentNodeId: getParent })).toEqual({
      type: 'close-theater',
    });

    // 3. Card Wall with deep sidebar filter -> steps filter up one level, then clears filter, then exits to Star Sea
    const filteredCards: RouteState = {
      view: 'cards',
      nodeId: 'cs',
      filterNodeId: 'cs-java-spring',
      cardId: null,
      returnView: 'cards',
    };
    expect(resolveEscapeStepUp(filteredCards, { directoryOpen: false, getParentNodeId: getParent })).toEqual({
      type: 'step-card-filter',
      filterNodeId: 'cs-lang-java',
    });
    expect(
      resolveEscapeStepUp(
        { ...filteredCards, filterNodeId: 'cs-programming' },
        { directoryOpen: false, getParentNodeId: getParent }
      )
    ).toEqual({ type: 'step-card-filter', filterNodeId: null });
    expect(
      resolveEscapeStepUp(
        { ...filteredCards, filterNodeId: null },
        { directoryOpen: false, getParentNodeId: getParent }
      )
    ).toEqual({ type: 'exit-cards', nodeId: 'cs' });

    // 4. My Atlas -> returns to Star Sea
    expect(
      resolveEscapeStepUp(
        { view: 'atlas', nodeId: 'cs', filterNodeId: null, cardId: null, returnView: 'atlas' },
        { directoryOpen: false, getParentNodeId: getParent }
      )
    ).toEqual({ type: 'exit-atlas', nodeId: 'cs' });

    // 5. Star Sea Depth 4 -> 3 -> 2 -> 1 -> 0 -> noop
    let curId: string | null = 'cs-java-spring';
    const visited: Array<string | null> = [];
    for (let step = 0; step < 6; step++) {
      const act = resolveEscapeStepUp(
        { view: 'sea', nodeId: curId, filterNodeId: null, cardId: null, returnView: 'sea' },
        { directoryOpen: false, getParentNodeId: getParent }
      );
      if (act.type === 'ascend-sea') {
        visited.push(act.parentNodeId);
        curId = act.parentNodeId;
      } else {
        visited.push('noop');
      }
    }
    expect(visited).toEqual(['cs-lang-java', 'cs-programming', 'cs', null, 'noop', 'noop']);
  });
});
