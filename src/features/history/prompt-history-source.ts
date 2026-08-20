import {
  IndexedDbStudioStorage,
  type PromptRecord,
  type StudioStorage,
} from "../../../database";
import {
  composePrompt,
} from "../../../packages/prompt-composer/src";
import {
  PromptHistoryService,
  type HistoryDiff,
  type HistoryTreeNode,
  type PromptHistoryExport,
  type PromptHistoryVersion,
  type VersionAnnotations,
} from "../../../packages/prompt-history/src";
import type {
  PromptId,
  PromptVersionId,
} from "../../../packages/shared-types/src";
import { LocalDatabase } from "../../infrastructure/local/database";

export type HistoryVersionFilter =
  | "all"
  | "original"
  | "major"
  | "branch"
  | "favorite";

export interface PromptHistoryWorkspaceQuery {
  search?: string;
  versionFilter?: HistoryVersionFilter;
  minimumRating?: 1 | 2 | 3 | 4 | 5;
}

export interface PromptHistoryGroup {
  prompt: PromptRecord;
  versions: PromptHistoryVersion[];
  tree: HistoryTreeNode[];
}

export interface PromptHistoryWorkspaceSnapshot {
  groups: PromptHistoryGroup[];
  versionCount: number;
}

export interface PromptHistoryWorkspaceSource {
  load(
    query?: PromptHistoryWorkspaceQuery,
  ): Promise<PromptHistoryWorkspaceSnapshot>;
  setActive(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion>;
  diff(
    promptId: PromptId,
    from: PromptVersionId | string,
    to: PromptVersionId | string,
  ): Promise<HistoryDiff>;
  restore(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion>;
  duplicate(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion>;
  annotate(
    promptId: PromptId,
    selector: PromptVersionId | string,
    changes: VersionAnnotations,
  ): Promise<PromptHistoryVersion>;
  export(
    promptId: PromptId,
  ): Promise<PromptHistoryExport>;
}

export class StudioPromptHistoryWorkspaceSource
  implements PromptHistoryWorkspaceSource
{
  private readonly history: PromptHistoryService;

  constructor(private readonly storage: StudioStorage) {
    this.history = new PromptHistoryService(storage);
  }

  async load(
    query: PromptHistoryWorkspaceQuery = {},
  ): Promise<PromptHistoryWorkspaceSnapshot> {
    const prompts = await this.storage.prompts.list({
      includeArchived: false,
    });
    const normalizedSearch = query.search?.trim().toLocaleLowerCase("en") ?? "";
    const groups = await Promise.all(
      prompts.map(async (prompt): Promise<PromptHistoryGroup | null> => {
        const [allVersions, tree] = await Promise.all([
          this.history.list(prompt.promptId),
          this.history.tree(prompt.promptId),
        ]);
        const promptMatches =
          !normalizedSearch ||
          `${prompt.title} ${prompt.originalText}`
            .toLocaleLowerCase("en")
            .includes(normalizedSearch);
        const versions = allVersions.filter((version) => {
          if (
            normalizedSearch &&
            !promptMatches &&
            !`${version.versionId} ${version.title} ${version.notes} ${
              version.cleanRenderPrompt ?? ""
            }`
              .toLocaleLowerCase("en")
              .includes(normalizedSearch)
          ) {
            return false;
          }
          if (
            query.minimumRating &&
            (version.rating ?? 0) < query.minimumRating
          ) {
            return false;
          }
          return matchesVersionFilter(
            version,
            query.versionFilter ?? "all",
          );
        });
        if (versions.length === 0) return null;
        const visibleIds = new Set(
          versions.map((version) => version.storageId),
        );
        return {
          prompt,
          versions,
          tree: filterTree(tree, visibleIds),
        };
      }),
    );
    const visible = groups
      .filter((group): group is PromptHistoryGroup => group !== null)
      .sort(
        (left, right) =>
          right.prompt.updatedAt.localeCompare(left.prompt.updatedAt) ||
          left.prompt.title.localeCompare(right.prompt.title),
      );
    return {
      groups: visible,
      versionCount: visible.reduce(
        (count, group) => count + group.versions.length,
        0,
      ),
    };
  }

  setActive(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion> {
    return this.history.setActive(promptId, selector);
  }

  diff(
    promptId: PromptId,
    from: PromptVersionId | string,
    to: PromptVersionId | string,
  ): Promise<HistoryDiff> {
    return this.history.diff(promptId, from, to);
  }

  async restore(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion> {
    const source = await this.history.get(promptId, selector);
    return this.history.restore(
      promptId,
      source.storageId,
      composePrompt(source.dna),
    );
  }

  async duplicate(
    promptId: PromptId,
    selector: PromptVersionId | string,
  ): Promise<PromptHistoryVersion> {
    const source = await this.history.get(promptId, selector);
    return this.history.duplicate(
      promptId,
      source.storageId,
      composePrompt(source.dna),
    );
  }

  annotate(
    promptId: PromptId,
    selector: PromptVersionId | string,
    changes: VersionAnnotations,
  ): Promise<PromptHistoryVersion> {
    return this.history.annotate(promptId, selector, changes);
  }

  export(promptId: PromptId): Promise<PromptHistoryExport> {
    return this.history.export(promptId);
  }
}

export async function openIndexedDbPromptHistoryWorkspaceSource(): Promise<PromptHistoryWorkspaceSource> {
  const database = new LocalDatabase();
  const storage = await IndexedDbStudioStorage.open(database);
  return new StudioPromptHistoryWorkspaceSource(storage);
}

function matchesVersionFilter(
  version: PromptHistoryVersion,
  filter: HistoryVersionFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "original":
      return version.versionId === "0P";
    case "major":
      return /^V\d+$/.test(version.versionId);
    case "branch":
      return /^V\d+-.+-\d+$/.test(version.versionId);
    case "favorite":
      return version.favorite;
  }
}

function filterTree(
  nodes: readonly HistoryTreeNode[],
  visibleIds: ReadonlySet<PromptVersionId>,
): HistoryTreeNode[] {
  return nodes.flatMap((node) => {
    const children = filterTree(node.children, visibleIds);
    if (visibleIds.has(node.version.storageId)) {
      return [{ version: node.version, children }];
    }
    return children;
  });
}
