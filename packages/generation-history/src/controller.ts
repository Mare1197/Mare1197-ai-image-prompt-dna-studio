import type {
  PreviewPreferences,
  PromptTextDiff,
  ViewerState,
} from "./types";

export function clampPreviewSize(value: number): number {
  if (!Number.isFinite(value)) return 180;
  return Math.min(360, Math.max(96, Math.round(value)));
}

export function adaptiveColumnCount(
  containerWidth: number,
  previewSize: number,
  gap = 12,
): number {
  const safeWidth = Math.max(0, containerWidth);
  const size = clampPreviewSize(previewSize);
  return Math.max(1, Math.floor((safeWidth + gap) / (size + gap)));
}

export function openViewer(
  orderedIds: readonly string[],
  activeId: string,
): ViewerState {
  const unique = [...new Set(orderedIds)];
  if (!unique.includes(activeId)) throw new Error("Viewer item is not in history");
  return { orderedIds: unique, activeId };
}

export function moveViewer(
  state: ViewerState,
  direction: "next" | "previous",
): ViewerState {
  const index = state.orderedIds.indexOf(state.activeId);
  if (index < 0 || state.orderedIds.length === 0) {
    throw new Error("Viewer state is invalid");
  }
  const delta = direction === "next" ? 1 : -1;
  const next =
    (index + delta + state.orderedIds.length) % state.orderedIds.length;
  return { ...state, activeId: state.orderedIds[next] };
}

export function toggleCompare(
  preferences: PreviewPreferences,
  resultId: string,
): PreviewPreferences {
  const selected = preferences.compareIds.includes(resultId)
    ? preferences.compareIds.filter((id) => id !== resultId)
    : [...preferences.compareIds, resultId];
  if (selected.length > 4) throw new Error("Compare supports at most four results");
  return { ...preferences, compareIds: selected };
}

export function compareIsReady(compareIds: readonly string[]): boolean {
  return compareIds.length === 2 || compareIds.length === 4;
}

export function diffPromptText(before: string, after: string): PromptTextDiff {
  return {
    changed: before !== after,
    before,
    after,
    commonPrefixLength: commonPrefix(before, after),
    commonSuffixLength: commonSuffix(before, after),
  };
}

function commonPrefix(left: string, right: string): number {
  let index = 0;
  while (left[index] !== undefined && left[index] === right[index]) index += 1;
  return index;
}

function commonSuffix(left: string, right: string): number {
  let count = 0;
  while (
    left[left.length - count - 1] !== undefined &&
    left[left.length - count - 1] === right[right.length - count - 1]
  ) {
    count += 1;
  }
  return count;
}

