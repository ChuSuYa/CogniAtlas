import { create } from 'zustand';
import type { RouteState } from './router';
import type { QualityPreference, QualityTier } from './quality';
import {
  readUserDataRaw,
  scheduleSaveUserData,
  saveImportedPackFile,
  removeImportedPackFile,
  setWindowTitle,
} from '../native/tauriBridge';
import { soundEngine } from '../audio/SoundEngine';
import type { Locale } from './i18n';

export type ThemeMode = 'dark' | 'light';
export type MasteryStatus = 'none' | 'familiar' | 'mastered';
export type PresetKind = 'none' | 'backend' | 'frontend' | 'designer';
export type ReviewRating = 'forgot' | 'fuzzy' | 'remembered';

export interface ReviewRecord {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextDueAt: number;
  lastReviewedAt: number;
}

export interface ImportedPackMeta {
  id: string;
  name: string;
  enabled: boolean;
  cardCount: number;
  importedAt: string;
}

export interface PersistedUserData {
  version: 1;
  locale?: Locale;
  theme: ThemeMode;
  soundEnabled: boolean;
  focusMode: boolean;
  reducedMotionOverride: boolean | null;
  qualityPreference: QualityPreference;
  preset: PresetKind;
  presetCardIds?: string[];
  recentCardId: string | null;
  recentSearches?: string[];
  mastery: Record<string, MasteryStatus>;
  notes: Record<string, string>;
  favorites: string[];
  reviews: Record<string, ReviewRecord>;
  importedPacks: ImportedPackMeta[];
}

export interface FlipRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ThemeWipeState {
  x: number;
  y: number;
  targetColor: string;
  id: number;
}

const DEFAULT_USER_DATA: PersistedUserData = {
  version: 1,
  locale: 'zh',
  theme: 'dark',
  soundEnabled: false,
  focusMode: false,
  reducedMotionOverride: null,
  qualityPreference: 'auto',
  preset: 'none',
  presetCardIds: [],
  recentCardId: null,
  recentSearches: [],
  mastery: {},
  notes: {},
  favorites: [],
  reviews: {},
  importedPacks: [],
};

function detectSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyDocumentTheme(theme: ThemeMode, reducedMotion: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
}

function applyDocumentLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  const title = locale === 'en' ? 'CogniAtlas' : '知域';
  document.title = title;
  void setWindowTitle(title);
}

interface AppStore {
  hydrated: boolean;
  introDone: boolean;
  locale: Locale;
  theme: ThemeMode;
  themeWipe: ThemeWipeState | null;
  soundEnabled: boolean;
  focusMode: boolean;
  systemReducedMotion: boolean;
  reducedMotionOverride: boolean | null;
  reducedMotion: boolean;
  qualityPreference: QualityPreference;
  resolvedQuality: QualityTier;

  // Navigation & interaction
  route: RouteState;
  hoveredStarId: string | null;
  focusedStarIndex: number;
  cursorLabel: string | null;
  searchOpen: boolean;
  recentSearches: string[];
  transitioning: 'diving' | 'entering-cards' | 'exiting-cards' | null;
  theaterFlipRect: FlipRect | null;
  packsRevision: number;

  // Persisted user learning data
  preset: PresetKind;
  presetCardIds: string[];
  recentCardId: string | null;
  mastery: Record<string, MasteryStatus>;
  notes: Record<string, string>;
  favorites: string[];
  reviews: Record<string, ReviewRecord>;
  importedPacks: ImportedPackMeta[];

  // Actions
  hydrate: () => Promise<void>;
  completeIntro: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
  setTheme: (theme: ThemeMode, origin?: { x: number; y: number }) => void;
  clearThemeWipe: () => void;
  toggleSound: () => void;
  toggleFocusMode: () => void;
  setReducedMotionOverride: (v: boolean | null) => void;
  setQualityPreference: (pref: QualityPreference) => void;
  setResolvedQuality: (tier: QualityTier) => void;

  setHoveredStarId: (id: string | null) => void;
  setFocusedStarIndex: (idx: number) => void;
  setCursorLabel: (label: string | null) => void;
  setSearchOpen: (open: boolean) => void;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  setTransitioning: (t: 'diving' | 'entering-cards' | 'exiting-cards' | null) => void;

  goToSea: (nodeId?: string | null) => void;
  openCardWall: (nodeId: string, filterNodeId?: string | null) => void;
  selectCardWallFilter: (filterNodeId: string | null) => void;
  openTheater: (cardId: string, nodeId: string | null, flipRect?: FlipRect | null) => void;
  closeTheater: () => void;
  switchTheaterCard: (cardId: string, nodeId: string | null) => void;
  goToAtlas: () => void;

  setCardMastery: (cardId: string, status: MasteryStatus) => void;
  toggleCardMastered: (cardId: string) => void;
  setCardNote: (cardId: string, note: string) => void;
  toggleFavorite: (cardId: string) => void;
  recordReview: (cardId: string, rating: ReviewRating) => void;
  applyPreset: (preset: PresetKind, cardIdsToMark: string[]) => void;

  registerImportedPack: (meta: ImportedPackMeta, rawJson: string) => Promise<void>;
  togglePackEnabled: (packId: string) => void;
  deleteImportedPack: (packId: string) => Promise<void>;
  getPersistedSnapshot: () => PersistedUserData;
  restoreSnapshot: (data: PersistedUserData) => void;
}

function buildPersistable(state: AppStore): PersistedUserData {
  return {
    version: 1,
    locale: state.locale,
    theme: state.theme,
    soundEnabled: state.soundEnabled,
    focusMode: state.focusMode,
    reducedMotionOverride: state.reducedMotionOverride,
    qualityPreference: state.qualityPreference,
    preset: state.preset,
    presetCardIds: state.presetCardIds,
    recentCardId: state.recentCardId,
    recentSearches: state.recentSearches,
    mastery: state.mastery,
    notes: state.notes,
    favorites: state.favorites,
    reviews: state.reviews,
    importedPacks: state.importedPacks,
  };
}

function persistLater(get: () => AppStore): void {
  scheduleSaveUserData(buildPersistable(get()), 500);
}

const initialSystemReduced = detectSystemReducedMotion();

export const useAppStore = create<AppStore>((set, get) => ({
  hydrated: false,
  introDone: false,
  locale: 'zh',
  theme: 'dark',
  themeWipe: null,
  soundEnabled: false,
  focusMode: false,
  systemReducedMotion: initialSystemReduced,
  reducedMotionOverride: null,
  reducedMotion: initialSystemReduced,
  qualityPreference: 'auto',
  resolvedQuality: 'high',

  route: {
    view: 'sea',
    nodeId: null,
    filterNodeId: null,
    cardId: null,
    returnView: 'sea',
  },
  hoveredStarId: null,
  focusedStarIndex: 0,
  cursorLabel: null,
  searchOpen: false,
  recentSearches: [],
  transitioning: null,
  theaterFlipRect: null,
  packsRevision: 0,

  preset: 'none',
  presetCardIds: [],
  recentCardId: null,
  mastery: {},
  notes: {},
  favorites: [],
  reviews: {},
  importedPacks: [],

  hydrate: async () => {
    const raw = await readUserDataRaw();
    let parsed: Partial<PersistedUserData> = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as Partial<PersistedUserData>;
      } catch {
        parsed = {};
      }
    }
    const merged: PersistedUserData = {
      ...DEFAULT_USER_DATA,
      ...parsed,
      mastery: parsed.mastery ?? {},
      notes: parsed.notes ?? {},
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      reviews: parsed.reviews ?? {},
      importedPacks: Array.isArray(parsed.importedPacks) ? parsed.importedPacks : [],
    };
    const sysReduced = detectSystemReducedMotion();
    const effectiveReduced = merged.reducedMotionOverride ?? sysReduced;
    const resolvedLocale: Locale = parsed.locale === 'en' ? 'en' : 'zh';
    applyDocumentTheme(merged.theme, effectiveReduced);
    applyDocumentLocale(resolvedLocale);
    soundEngine.setEnabled(merged.soundEnabled);

    set({
      hydrated: true,
      locale: resolvedLocale,
      theme: merged.theme,
      soundEnabled: merged.soundEnabled,
      focusMode: merged.focusMode,
      systemReducedMotion: sysReduced,
      reducedMotionOverride: merged.reducedMotionOverride,
      reducedMotion: effectiveReduced,
      qualityPreference: merged.qualityPreference,
      resolvedQuality:
        merged.qualityPreference === 'auto' ? get().resolvedQuality : merged.qualityPreference,
      preset: merged.preset,
      presetCardIds: Array.isArray(parsed.presetCardIds) ? parsed.presetCardIds : [],
      recentCardId: merged.recentCardId,
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches.slice(0, 8) : [],
      mastery: merged.mastery,
      notes: merged.notes,
      favorites: merged.favorites,
      reviews: merged.reviews,
      importedPacks: merged.importedPacks,
    });
  },

  completeIntro: () => set({ introDone: true }),

  setLocale: (next) => {
    if (get().locale === next) return;
    applyDocumentLocale(next);
    set({ locale: next });
    persistLater(get);
  },

  toggleLocale: () => {
    const next: Locale = get().locale === 'zh' ? 'en' : 'zh';
    get().setLocale(next);
  },

  toggleTheme: (origin) => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next, origin);
  },

  setTheme: (next, origin) => {
    const current = get().theme;
    if (current === next) return;
    applyDocumentTheme(next, get().reducedMotion);
    const wipe: ThemeWipeState | null = get().reducedMotion
      ? null
      : {
          x: origin?.x ?? window.innerWidth - 180,
          y: origin?.y ?? 22,
          targetColor: next === 'dark' ? '#050608' : '#F2EFE7',
          id: Date.now(),
        };
    set({ theme: next, themeWipe: wipe });
    persistLater(get);
  },

  clearThemeWipe: () => set({ themeWipe: null }),

  toggleSound: () => {
    const next = !get().soundEnabled;
    soundEngine.setEnabled(next);
    if (next) soundEngine.playClick(4);
    set({ soundEnabled: next });
    persistLater(get);
  },

  toggleFocusMode: () => {
    set((s) => ({ focusMode: !s.focusMode }));
    persistLater(get);
  },

  setReducedMotionOverride: (v) => {
    const effective = v ?? get().systemReducedMotion;
    applyDocumentTheme(get().theme, effective);
    set({ reducedMotionOverride: v, reducedMotion: effective });
    persistLater(get);
  },

  setQualityPreference: (pref) => {
    set((s) => ({
      qualityPreference: pref,
      resolvedQuality: pref === 'auto' ? s.resolvedQuality : pref,
    }));
    persistLater(get);
  },

  setResolvedQuality: (tier) => set({ resolvedQuality: tier }),

  setHoveredStarId: (id) => set({ hoveredStarId: id }),
  setFocusedStarIndex: (idx) => set({ focusedStarIndex: idx }),
  setCursorLabel: (label) => set({ cursorLabel: label }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  addRecentSearch: (q) => {
    const clean = q.trim();
    if (!clean) return;
    set((s) => {
      const next = [clean, ...s.recentSearches.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      return { recentSearches: next };
    });
    persistLater(get);
  },
  clearRecentSearches: () => {
    set({ recentSearches: [] });
    persistLater(get);
  },
  setTransitioning: (t) => set({ transitioning: t }),

  goToSea: (nodeId = null) => {
    set({
      route: {
        view: 'sea',
        nodeId,
        filterNodeId: null,
        cardId: null,
        returnView: 'sea',
      },
      hoveredStarId: null,
      focusedStarIndex: 0,
      cursorLabel: null,
      theaterFlipRect: null,
    });
  },

  openCardWall: (nodeId, filterNodeId = null) => {
    set({
      route: {
        view: 'cards',
        nodeId,
        filterNodeId,
        cardId: null,
        returnView: 'cards',
      },
      hoveredStarId: null,
      cursorLabel: null,
      theaterFlipRect: null,
    });
  },

  selectCardWallFilter: (filterNodeId) => {
    set((s) => ({
      route: {
        ...s.route,
        filterNodeId,
      },
    }));
  },

  openTheater: (cardId, nodeId, flipRect = null) => {
    set((s) => ({
      route: {
        ...s.route,
        view: 'theater',
        nodeId: nodeId ?? s.route.nodeId,
        cardId,
        returnView: s.route.view === 'theater' ? s.route.returnView : s.route.view,
      },
      recentCardId: cardId,
      theaterFlipRect: flipRect,
      searchOpen: false,
    }));
    persistLater(get);
  },

  closeTheater: () => {
    set((s) => {
      const target = s.route.returnView;
      if (target === 'cards' && s.route.nodeId) {
        return {
          route: {
            ...s.route,
            view: 'cards',
            cardId: null,
          },
          theaterFlipRect: null,
        };
      }
      if (target === 'atlas') {
        return {
          route: {
            ...s.route,
            view: 'atlas',
            cardId: null,
          },
          theaterFlipRect: null,
        };
      }
      return {
        route: {
          ...s.route,
          view: 'sea',
          cardId: null,
          returnView: 'sea',
        },
        theaterFlipRect: null,
      };
    });
  },

  switchTheaterCard: (cardId, nodeId) => {
    set((s) => ({
      route: {
        ...s.route,
        view: 'theater',
        nodeId: nodeId ?? s.route.nodeId,
        cardId,
      },
      recentCardId: cardId,
      theaterFlipRect: null,
    }));
    persistLater(get);
  },

  goToAtlas: () => {
    set((s) => ({
      route: {
        ...s.route,
        view: 'atlas',
        cardId: null,
        returnView: 'atlas',
      },
      theaterFlipRect: null,
    }));
  },

  setCardMastery: (cardId, status) => {
    set((s) => {
      const next = { ...s.mastery };
      if (status === 'none') {
        delete next[cardId];
      } else {
        next[cardId] = status;
      }
      return { mastery: next };
    });
    persistLater(get);
  },

  toggleCardMastered: (cardId) => {
    const current = get().mastery[cardId] ?? 'none';
    const next: MasteryStatus = current === 'mastered' ? 'none' : 'mastered';
    get().setCardMastery(cardId, next);
  },

  setCardNote: (cardId, note) => {
    set((s) => {
      const next = { ...s.notes };
      if (note.trim().length === 0) {
        delete next[cardId];
      } else {
        next[cardId] = note;
      }
      return { notes: next };
    });
    persistLater(get);
  },

  toggleFavorite: (cardId) => {
    set((s) => {
      const exists = s.favorites.includes(cardId);
      const favorites = exists
        ? s.favorites.filter((id) => id !== cardId)
        : [...s.favorites, cardId];
      return { favorites };
    });
    persistLater(get);
  },

  recordReview: (cardId, rating) => {
    const now = Date.now();
    const DAY_MS = 86_400_000;
    const prev = get().reviews[cardId] ?? {
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      nextDueAt: now,
      lastReviewedAt: now,
    };

    let intervalDays = prev.intervalDays;
    let easeFactor = prev.easeFactor;
    let repetitions = prev.repetitions;

    if (rating === 'forgot') {
      repetitions = 0;
      intervalDays = 1;
      easeFactor = Math.max(1.3, prev.easeFactor - 0.2);
    } else if (rating === 'fuzzy') {
      repetitions = Math.max(1, prev.repetitions);
      intervalDays = prev.intervalDays <= 1 ? 1 : Math.round(prev.intervalDays * 1.2);
      easeFactor = Math.max(1.3, prev.easeFactor - 0.08);
    } else {
      repetitions = prev.repetitions + 1;
      if (repetitions === 1) intervalDays = 1;
      else if (repetitions === 2) intervalDays = 3;
      else intervalDays = Math.max(4, Math.round(prev.intervalDays * prev.easeFactor));
      easeFactor = Math.min(2.8, prev.easeFactor + 0.1);
    }

    const updated: ReviewRecord = {
      intervalDays,
      easeFactor: Number(easeFactor.toFixed(2)),
      repetitions,
      nextDueAt: now + intervalDays * DAY_MS,
      lastReviewedAt: now,
    };

    set((s) => {
      const nextMastery = { ...s.mastery };
      if (rating === 'remembered' && repetitions >= 2) {
        nextMastery[cardId] = 'mastered';
      } else if (rating === 'remembered' && !nextMastery[cardId]) {
        nextMastery[cardId] = 'familiar';
      }
      return {
        reviews: { ...s.reviews, [cardId]: updated },
        mastery: nextMastery,
      };
    });
    persistLater(get);
  },

  applyPreset: (preset, cardIdsToMark) => {
    set((s) => {
      const nextMastery = { ...s.mastery };
      for (const prevId of s.presetCardIds) {
        if (nextMastery[prevId] === 'familiar') {
          delete nextMastery[prevId];
        }
      }
      const appliedIds: string[] = [];
      for (const id of cardIdsToMark) {
        if (nextMastery[id] !== 'mastered') {
          if (nextMastery[id] !== 'familiar') {
            appliedIds.push(id);
          }
          nextMastery[id] = 'familiar';
        }
      }
      return { preset, presetCardIds: appliedIds, mastery: nextMastery };
    });
    persistLater(get);
  },

  registerImportedPack: async (meta, rawJson) => {
    await saveImportedPackFile(meta.id, rawJson);
    set((s) => {
      const filtered = s.importedPacks.filter((p) => p.id !== meta.id);
      return {
        importedPacks: [...filtered, meta],
        packsRevision: s.packsRevision + 1,
      };
    });
    persistLater(get);
  },

  togglePackEnabled: (packId) => {
    set((s) => ({
      importedPacks: s.importedPacks.map((p) =>
        p.id === packId ? { ...p, enabled: !p.enabled } : p
      ),
      packsRevision: s.packsRevision + 1,
    }));
    persistLater(get);
  },

  deleteImportedPack: async (packId) => {
    await removeImportedPackFile(packId);
    set((s) => ({
      importedPacks: s.importedPacks.filter((p) => p.id !== packId),
      packsRevision: s.packsRevision + 1,
    }));
    persistLater(get);
  },

  getPersistedSnapshot: () => buildPersistable(get()),

  restoreSnapshot: (data) => {
    const effectiveReduced = data.reducedMotionOverride ?? get().systemReducedMotion;
    const restoredLocale: Locale = data.locale === 'en' ? 'en' : get().locale;
    applyDocumentTheme(data.theme, effectiveReduced);
    applyDocumentLocale(restoredLocale);
    soundEngine.setEnabled(data.soundEnabled);
    set({
      locale: restoredLocale,
      theme: data.theme,
      soundEnabled: data.soundEnabled,
      focusMode: data.focusMode,
      reducedMotionOverride: data.reducedMotionOverride,
      reducedMotion: effectiveReduced,
      qualityPreference: data.qualityPreference,
      preset: data.preset,
      presetCardIds: Array.isArray(data.presetCardIds) ? data.presetCardIds : [],
      recentCardId: data.recentCardId,
      recentSearches: Array.isArray(data.recentSearches) ? data.recentSearches.slice(0, 8) : [],
      mastery: data.mastery ?? {},
      notes: data.notes ?? {},
      favorites: data.favorites ?? [],
      reviews: data.reviews ?? {},
      importedPacks: data.importedPacks ?? [],
      packsRevision: get().packsRevision + 1,
    });
    persistLater(get);
  },
}));
