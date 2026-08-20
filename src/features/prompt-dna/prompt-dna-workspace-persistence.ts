import {
  IndexedDbStudioStorage,
  type SettingsRecord,
  type StudioStorage,
} from "../../../database";
import {
  composePrompt,
} from "../../../packages/prompt-composer/src";
import {
  restorePromptDNA,
  serializePromptDNA,
  type PromptDNA,
} from "../../../packages/prompt-dna/src";
import {
  PromptHistoryService,
  type PromptHistoryVersion,
} from "../../../packages/prompt-history/src";
import type {
  JsonValue,
  PromptId,
} from "../../../packages/shared-types/src";
import {
  generateDefaultVariationBundle,
  persistVariation,
  type VariationResult,
} from "../../../packages/variation-engine/src";
import { LocalDatabase } from "../../infrastructure/local/database";
import { createDefaultVariationCandidates } from "./prompt-dna-workspace-service";

const ACTIVE_WORKSPACE_ID = "prompt-dna-workspace:active";
const WORKSPACE_PROMPT_ID = "prompt-dna-workspace" as PromptId;

interface StoredWorkspaceData {
  type: "prompt-dna-workspace";
  promptId: PromptId;
  serializedDna: string;
}

export interface PersistedWorkspaceVariation {
  variation: VariationResult;
  history: PromptHistoryVersion;
}

export interface PromptDnaWorkspacePersistence {
  load(): Promise<PromptDNA | null>;
  save(dna: PromptDNA): Promise<void>;
  generateDefaultVariations(
    parent: PromptDNA,
  ): Promise<PersistedWorkspaceVariation[]>;
}

export class StudioPromptDnaWorkspacePersistence
  implements PromptDnaWorkspacePersistence
{
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly storage: StudioStorage,
    private readonly promptId: PromptId = WORKSPACE_PROMPT_ID,
  ) {}

  async load(): Promise<PromptDNA | null> {
    await this.queue;
    const record = await this.storage.settings.get(ACTIVE_WORKSPACE_ID);
    const data = parseWorkspaceData(record?.data);
    return data ? restorePromptDNA(data.serializedDna) : null;
  }

  save(dna: PromptDNA): Promise<void> {
    const serializedDna = serializePromptDNA(dna);
    const task = this.queue.then(() => this.saveSerialized(serializedDna));
    this.queue = task.catch(() => undefined);
    return task;
  }

  async generateDefaultVariations(
    parent: PromptDNA,
  ): Promise<PersistedWorkspaceVariation[]> {
    await this.queue;
    const composition = composePrompt(parent);
    const history = new PromptHistoryService(this.storage);
    const existingPrompt = await this.storage.prompts.get(this.promptId);
    if (!existingPrompt) {
      await history.initialize({
        promptId: this.promptId,
        title: parent.goal.title || "Prompt DNA workspace",
        originalText: parent.originalPrompt,
        dna: parent,
      });
    }
    const parentVersion = await history.save({
      promptId: this.promptId,
      dna: parent,
      composition,
      title: parent.goal.title || "Prompt DNA",
      kind: "major",
    });
    const variations = generateDefaultVariationBundle(
      parentVersion.dna,
      createDefaultVariationCandidates(parentVersion.dna),
      { parentVersionId: parentVersion.storageId },
    );
    const persisted: PersistedWorkspaceVariation[] = [];
    for (const variation of variations) {
      const saved = await persistVariation(variation, {
        history,
        promptId: this.promptId,
      });
      persisted.push({
        variation: saved.variation,
        history: saved.version,
      });
    }
    await history.setActive(this.promptId, parentVersion.storageId);
    return persisted;
  }

  private async saveSerialized(serializedDna: string): Promise<void> {
    const existing = await this.storage.settings.get(ACTIVE_WORKSPACE_ID);
    const now = new Date().toISOString();
    const data: StoredWorkspaceData = {
      type: "prompt-dna-workspace",
      promptId: this.promptId,
      serializedDna,
    };
    const record: SettingsRecord = {
      id: ACTIVE_WORKSPACE_ID,
      kind: "settings",
      name: "Active Prompt DNA workspace",
      data: data as unknown as JsonValue,
      revision: existing ? existing.revision + 1 : 1,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      archivedAt: null,
    };
    await this.storage.settings.save(record, {
      expectedRevision: existing?.revision ?? null,
    });
  }
}

export async function openIndexedDbPromptDnaWorkspacePersistence(): Promise<PromptDnaWorkspacePersistence> {
  const database = new LocalDatabase();
  const storage = await IndexedDbStudioStorage.open(database);
  return new StudioPromptDnaWorkspacePersistence(storage);
}

function parseWorkspaceData(value: JsonValue | undefined): StoredWorkspaceData | null {
  if (
    !value ||
    Array.isArray(value) ||
    typeof value !== "object" ||
    value.type !== "prompt-dna-workspace" ||
    typeof value.promptId !== "string" ||
    typeof value.serializedDna !== "string"
  ) {
    return null;
  }
  return {
    type: "prompt-dna-workspace",
    promptId: value.promptId as PromptId,
    serializedDna: value.serializedDna,
  };
}
