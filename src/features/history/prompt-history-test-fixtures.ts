import type { StudioStorage } from "../../../database";
import { composePrompt } from "../../../packages/prompt-composer/src";
import {
  createPromptDNA,
  mutatePromptDNA,
  type PromptDNA,
} from "../../../packages/prompt-dna/src";
import { PromptHistoryService } from "../../../packages/prompt-history/src";
import type {
  PromptDNAId,
  PromptId,
} from "../../../packages/shared-types/src";

export const HISTORY_TEST_PROMPT_ID =
  "history-workspace-prompt" as PromptId;
const NOW = "2025-07-31T08:00:00.000Z";

export async function seedPromptHistory(storage: StudioStorage) {
  const history = new PromptHistoryService(storage);
  const original = document("dna-history-original", "Eye-level launch image");
  await history.initialize({
    promptId: HISTORY_TEST_PROMPT_ID,
    title: "Launch history",
    originalText: original.originalPrompt,
    dna: original,
    now: NOW,
  });
  const majorDna = changedCamera(
    document("dna-history-major", "Eye-level launch image"),
    "eye level",
  );
  const major = await history.save({
    promptId: HISTORY_TEST_PROMPT_ID,
    dna: majorDna,
    composition: composePrompt(majorDna),
    title: "Controlled launch",
    kind: "major",
    now: "2025-07-31T08:10:00.000Z",
  });
  const branchDna = changedCamera(
    document("dna-history-branch", "Eye-level launch image"),
    "dramatic low angle",
  );
  const branch = await history.save({
    promptId: HISTORY_TEST_PROMPT_ID,
    dna: branchDna,
    composition: composePrompt(branchDna),
    title: "Camera branch",
    kind: "branch",
    direction: "Camera",
    parentStorageId: major.storageId,
    now: "2025-07-31T08:20:00.000Z",
  });
  await history.setActive(HISTORY_TEST_PROMPT_ID, major.storageId);
  return { original, major, branch };
}

function document(id: string, intent: string): PromptDNA {
  return createPromptDNA({
    id: id as PromptDNAId,
    originalPrompt: intent,
    goal: {
      title: "Launch campaign",
      intent,
    },
    now: NOW,
  });
}

function changedCamera(dna: PromptDNA, angle: string): PromptDNA {
  const initialized = mutatePromptDNA(dna, [
    {
      op: "set",
      target: { scope: "document", path: "/camera" },
      value: {
        entryId: null,
        description: "35mm campaign camera",
        details: [],
        lens: "35mm",
        angle,
      },
    },
  ]);
  if (!initialized.applied) {
    throw new Error(initialized.issues.map((issue) => issue.message).join("; "));
  }
  return initialized.dna;
}
