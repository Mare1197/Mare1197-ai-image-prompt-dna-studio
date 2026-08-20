"use client";

import { create } from "zustand";

export const WORKSPACE_PREFERENCES_KEY = "prompt-dna-studio:workspace-v1";

export type WorkspaceTheme =
  | "graphite"
  | "mage"
  | "black-green"
  | "high-contrast"
  | "light";

export type BankEntryInteractionState =
  | "selected"
  | "locked"
  | "excluded";

export interface BankBrowserFilterState {
  activeBank: string;
  activeCategory: string;
  query: string;
  favoritesOnly: boolean;
  userOnly: boolean;
}

export interface HistoryBrowserFilterState {
  view: "tree" | "timeline" | "list";
  search: string;
  versionFilter: "all" | "original" | "major" | "branch" | "favorite";
  minimumRating: 0 | 1 | 2 | 3 | 4 | 5;
}

interface PersistedWorkspacePreferences {
  navCollapsed: boolean;
  contextPanelOpen: boolean;
  contextPanelPinned: boolean;
  contextPanelWidth: number;
  dockCollapsed: boolean;
  dockHeight: number;
  theme: WorkspaceTheme;
  reducedMotion: boolean;
  bankEntryStates: Record<string, BankEntryInteractionState>;
  bankBrowserFilters: BankBrowserFilterState;
  historyBrowserFilters: HistoryBrowserFilterState;
  routeScrollPositions: Record<string, number>;
}

interface WorkspaceState extends PersistedWorkspacePreferences {
  hydrated: boolean;
  hydrate: () => void;
  setNavCollapsed: (collapsed: boolean) => void;
  setContextPanelOpen: (open: boolean) => void;
  setContextPanelPinned: (pinned: boolean) => void;
  setContextPanelWidth: (width: number) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setDockHeight: (height: number) => void;
  setTheme: (theme: WorkspaceTheme) => void;
  setReducedMotion: (reduced: boolean) => void;
  setBankEntryState: (
    entryId: string,
    interactionState: BankEntryInteractionState | null,
  ) => void;
  setBankBrowserFilters: (changes: Partial<BankBrowserFilterState>) => void;
  setHistoryBrowserFilters: (
    changes: Partial<HistoryBrowserFilterState>,
  ) => void;
  setRouteScrollPosition: (routeKey: string, scrollTop: number) => void;
}

export const DEFAULT_WORKSPACE_PREFERENCES: PersistedWorkspacePreferences = {
  navCollapsed: true,
  contextPanelOpen: true,
  contextPanelPinned: true,
  contextPanelWidth: 296,
  dockCollapsed: false,
  dockHeight: 246,
  theme: "graphite",
  reducedMotion: false,
  bankEntryStates: {},
  bankBrowserFilters: {
    activeBank: "style",
    activeCategory: "",
    query: "",
    favoritesOnly: false,
    userOnly: false,
  },
  historyBrowserFilters: {
    view: "tree",
    search: "",
    versionFilter: "all",
    minimumRating: 0,
  },
  routeScrollPositions: {},
};

const WORKSPACE_THEMES = new Set<WorkspaceTheme>([
  "graphite",
  "mage",
  "black-green",
  "high-contrast",
  "light",
]);

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  const update = (patch: Partial<PersistedWorkspacePreferences>) => {
    set(patch);
    persistWorkspacePreferences({
      ...selectPersisted(get()),
      ...patch,
    });
  };

  return {
    ...DEFAULT_WORKSPACE_PREFERENCES,
    hydrated: false,
    hydrate: () => {
      if (get().hydrated) return;
      set({
        ...readWorkspacePreferences(),
        hydrated: true,
      });
    },
    setNavCollapsed: (navCollapsed) => update({ navCollapsed }),
    setContextPanelOpen: (contextPanelOpen) =>
      update({ contextPanelOpen }),
    setContextPanelPinned: (contextPanelPinned) =>
      update({ contextPanelPinned }),
    setContextPanelWidth: (contextPanelWidth) =>
      update({
        contextPanelWidth: clamp(contextPanelWidth, 232, 520),
      }),
    setDockCollapsed: (dockCollapsed) => update({ dockCollapsed }),
    setDockHeight: (dockHeight) =>
      update({ dockHeight: clamp(dockHeight, 176, 520) }),
    setTheme: (theme) => update({ theme }),
    setReducedMotion: (reducedMotion) => update({ reducedMotion }),
    setBankEntryState: (entryId, interactionState) => {
      const bankEntryStates = { ...get().bankEntryStates };
      if (interactionState) {
        bankEntryStates[entryId] = interactionState;
      } else {
        delete bankEntryStates[entryId];
      }
      update({ bankEntryStates });
    },
    setBankBrowserFilters: (changes) =>
      update({
        bankBrowserFilters: {
          ...get().bankBrowserFilters,
          ...changes,
        },
      }),
    setHistoryBrowserFilters: (changes) =>
      update({
        historyBrowserFilters: {
          ...get().historyBrowserFilters,
          ...changes,
        },
      }),
    setRouteScrollPosition: (routeKey, scrollTop) =>
      update({
        routeScrollPositions: {
          ...get().routeScrollPositions,
          [routeKey]: clamp(scrollTop, 0, Number.MAX_SAFE_INTEGER),
        },
      }),
  };
});

export function resetWorkspaceStoreForTests(): void {
  useWorkspaceStore.setState({
    ...DEFAULT_WORKSPACE_PREFERENCES,
    bankEntryStates: {},
    hydrated: false,
  });
}

function selectPersisted(
  state: Pick<
    WorkspaceState,
    keyof PersistedWorkspacePreferences
  >,
): PersistedWorkspacePreferences {
  return {
    navCollapsed: state.navCollapsed,
    contextPanelOpen: state.contextPanelOpen,
    contextPanelPinned: state.contextPanelPinned,
    contextPanelWidth: state.contextPanelWidth,
    dockCollapsed: state.dockCollapsed,
    dockHeight: state.dockHeight,
    theme: state.theme,
    reducedMotion: state.reducedMotion,
    bankEntryStates: state.bankEntryStates,
    bankBrowserFilters: state.bankBrowserFilters,
    historyBrowserFilters: state.historyBrowserFilters,
    routeScrollPositions: state.routeScrollPositions,
  };
}

function readWorkspacePreferences(): PersistedWorkspacePreferences {
  if (typeof window === "undefined") {
    return { ...DEFAULT_WORKSPACE_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_PREFERENCES };
    const value = JSON.parse(raw) as Partial<PersistedWorkspacePreferences>;
    return {
      navCollapsed:
        typeof value.navCollapsed === "boolean"
          ? value.navCollapsed
          : DEFAULT_WORKSPACE_PREFERENCES.navCollapsed,
      contextPanelOpen:
        typeof value.contextPanelOpen === "boolean"
          ? value.contextPanelOpen
          : DEFAULT_WORKSPACE_PREFERENCES.contextPanelOpen,
      contextPanelPinned:
        typeof value.contextPanelPinned === "boolean"
          ? value.contextPanelPinned
          : DEFAULT_WORKSPACE_PREFERENCES.contextPanelPinned,
      contextPanelWidth:
        typeof value.contextPanelWidth === "number"
          ? clamp(value.contextPanelWidth, 232, 520)
          : DEFAULT_WORKSPACE_PREFERENCES.contextPanelWidth,
      dockCollapsed:
        typeof value.dockCollapsed === "boolean"
          ? value.dockCollapsed
          : DEFAULT_WORKSPACE_PREFERENCES.dockCollapsed,
      dockHeight:
        typeof value.dockHeight === "number"
          ? clamp(value.dockHeight, 176, 520)
          : DEFAULT_WORKSPACE_PREFERENCES.dockHeight,
      theme:
        value.theme && WORKSPACE_THEMES.has(value.theme)
          ? value.theme
          : DEFAULT_WORKSPACE_PREFERENCES.theme,
      reducedMotion:
        typeof value.reducedMotion === "boolean"
          ? value.reducedMotion
          : DEFAULT_WORKSPACE_PREFERENCES.reducedMotion,
      bankEntryStates: isBankEntryStateMap(value.bankEntryStates)
        ? value.bankEntryStates
        : {},
      bankBrowserFilters: isBankBrowserFilterState(value.bankBrowserFilters)
        ? value.bankBrowserFilters
        : DEFAULT_WORKSPACE_PREFERENCES.bankBrowserFilters,
      historyBrowserFilters: isHistoryBrowserFilterState(
        value.historyBrowserFilters,
      )
        ? value.historyBrowserFilters
        : DEFAULT_WORKSPACE_PREFERENCES.historyBrowserFilters,
      routeScrollPositions: isScrollPositionMap(value.routeScrollPositions)
        ? value.routeScrollPositions
        : {},
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_PREFERENCES };
  }
}

function persistWorkspacePreferences(
  value: PersistedWorkspacePreferences,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WORKSPACE_PREFERENCES_KEY,
      JSON.stringify(value),
    );
  } catch {
    // Layout changes remain usable for the current session when storage is full.
  }
}

function isBankEntryStateMap(
  value: unknown,
): value is Record<string, BankEntryInteractionState> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every(
    (item) =>
      item === "selected" || item === "locked" || item === "excluded",
  );
}

function isBankBrowserFilterState(
  value: unknown,
): value is BankBrowserFilterState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Partial<BankBrowserFilterState>;
  return (
    typeof candidate.activeBank === "string" &&
    typeof candidate.activeCategory === "string" &&
    typeof candidate.query === "string" &&
    typeof candidate.favoritesOnly === "boolean" &&
    typeof candidate.userOnly === "boolean"
  );
}

function isHistoryBrowserFilterState(
  value: unknown,
): value is HistoryBrowserFilterState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Partial<HistoryBrowserFilterState>;
  return (
    candidate.view !== undefined &&
    ["tree", "timeline", "list"].includes(candidate.view) &&
    typeof candidate.search === "string" &&
    candidate.versionFilter !== undefined &&
    ["all", "original", "major", "branch", "favorite"].includes(
      candidate.versionFilter,
    ) &&
    Number.isInteger(candidate.minimumRating) &&
    Number(candidate.minimumRating) >= 0 &&
    Number(candidate.minimumRating) <= 5
  );
}

function isScrollPositionMap(
  value: unknown,
): value is Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, scrollTop]) =>
      key.length > 0 &&
      typeof scrollTop === "number" &&
      Number.isFinite(scrollTop) &&
      scrollTop >= 0,
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, Math.round(value)));
}
