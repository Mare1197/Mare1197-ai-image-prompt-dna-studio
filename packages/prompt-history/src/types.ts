import type { StudioStorage } from "../../../database";
import type {
  IsoDateTime,
  ProjectId,
  PromptId,
  PromptVersionId,
} from "../../shared-types/src";
import type {
  DnaAddress,
  PromptDNA,
  PromptDNAAdapterId,
  PromptDNADiffEntry,
} from "../../prompt-dna/src";
import type { PromptComposition } from "../../prompt-composer/src";

export interface PromptHistoryMetadata {
  title: string;
  favorite: boolean;
  rating: 1 | 2 | 3 | 4 | 5 | null;
  notes: string;
  changedFields: string[];
  restoredFrom: PromptVersionId | null;
  duplicatedFrom: PromptVersionId | null;
}

export interface PromptHistoryVersion {
  storageId: PromptVersionId;
  versionId: string;
  promptId: PromptId;
  title: string;
  parentStorageId: PromptVersionId | null;
  parentVersionId: string | null;
  cleanRenderPrompt: string | null;
  dna: PromptDNA;
  adapterId: PromptDNAAdapterId | null;
  references: PromptDNA["references"];
  locks: PromptDNA["directives"];
  changedFields: string[];
  rating: 1 | 2 | 3 | 4 | 5 | null;
  favorite: boolean;
  notes: string;
  isActive: boolean;
  restoredFrom: PromptVersionId | null;
  duplicatedFrom: PromptVersionId | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface InitializeHistoryInput {
  promptId: PromptId;
  projectId?: ProjectId | null;
  title: string;
  originalText: string;
  dna: PromptDNA;
  now?: IsoDateTime;
}

export interface SaveHistoryVersionInput {
  promptId: PromptId;
  dna: PromptDNA;
  composition: PromptComposition;
  title: string;
  kind: "major" | "branch";
  direction?: string;
  parentStorageId?: PromptVersionId | null;
  now?: IsoDateTime;
  restoredFrom?: PromptVersionId | null;
  duplicatedFrom?: PromptVersionId | null;
}

export interface HistoryQuery {
  search?: string;
  favorite?: boolean;
  minimumRating?: 1 | 2 | 3 | 4 | 5;
  parentStorageId?: PromptVersionId | null;
}

export interface HistoryDiff {
  from: PromptHistoryVersion;
  to: PromptHistoryVersion;
  dna: PromptDNADiffEntry[];
  prompt: {
    changed: boolean;
    before: string | null;
    after: string | null;
    commonPrefixLength: number;
    commonSuffixLength: number;
  };
}

export interface HistoryTreeNode {
  version: PromptHistoryVersion;
  children: HistoryTreeNode[];
}

export interface PromptHistoryExport {
  format: "prompt-dna-history";
  version: 1;
  exportedAt: IsoDateTime;
  prompt: {
    id: PromptId;
    title: string;
    originalText: string;
    activeVersionId: PromptVersionId | null;
  };
  versions: PromptHistoryVersion[];
}

export interface PromptHistoryServiceOptions {
  storage: StudioStorage;
}

export interface VersionAnnotations {
  title?: string;
  favorite?: boolean;
  rating?: 1 | 2 | 3 | 4 | 5 | null;
  notes?: string;
  now?: IsoDateTime;
}

export interface HistoryBranchDescriptor {
  parent: PromptVersionId;
  changed: DnaAddress[];
}
