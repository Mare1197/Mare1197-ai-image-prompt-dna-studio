import type {
  NamedPresetSize,
  PromptDNAId,
  PromptVersionId,
} from "../../shared-types/src";

export interface GenerationHistoryItem {
  id: string;
  batchId: string;
  assetId: string;
  assetVersionId: string;
  promptVersionId: PromptVersionId;
  dnaId: PromptDNAId;
  cleanRenderPrompt: string;
  providerId: "chatgpt-images" | "nano-banana-pro";
  modelId: string;
  presetSize: NamedPresetSize;
  favorite: boolean;
  rating: 1 | 2 | 3 | 4 | 5 | null;
  notes: string;
  createdAt: string;
}

export interface GenerationHistoryBatch {
  id: string;
  itemIds: string[];
  createdAt: string;
}

export interface PreviewPreferences {
  previewSize: number;
  compareIds: string[];
}

export interface ViewerState {
  orderedIds: string[];
  activeId: string;
}

export interface PromptTextDiff {
  changed: boolean;
  before: string;
  after: string;
  commonPrefixLength: number;
  commonSuffixLength: number;
}

