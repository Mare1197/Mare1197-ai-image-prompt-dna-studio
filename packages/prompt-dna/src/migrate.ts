import type {
  ProjectId,
  PromptDNAId,
} from "../../shared-types/src";
import { BoundaryValidationError } from "../../validation/src";
import { createPromptDNA } from "./create";
import { legacyPromptDNAV0Schema } from "./schema";
import { restorePromptDNA } from "./serialize";
import type { PromptDNA } from "./types";

export function migratePromptDNA(value: unknown): PromptDNA {
  if (!value || typeof value !== "object" || !("schemaVersion" in value)) {
    throw migrationError("Prompt DNA schemaVersion is missing.");
  }
  const version = (value as { schemaVersion: unknown }).schemaVersion;
  if (version === 1) {
    return restorePromptDNA(JSON.stringify(value));
  }
  if (version === 0) {
    const legacy = legacyPromptDNAV0Schema.safeParse(value);
    if (!legacy.success) {
      throw new BoundaryValidationError(
        "Legacy Prompt DNA failed validation",
        legacy.error.issues.map((issue) => ({
          code: `legacy-${issue.code}`,
          severity: "error" as const,
          path: `/${issue.path.map(String).join("/")}`,
          message: issue.message,
          source: "import" as const,
          repairable: false,
        })),
      );
    }
    const migrated = createPromptDNA({
      id: legacy.data.id as PromptDNAId,
      projectId: (legacy.data.projectId ?? null) as ProjectId | null,
      originalPrompt: legacy.data.originalPrompt,
      goal: {
        title: legacy.data.goal?.title ?? "",
        intent: legacy.data.goal?.intent ?? "",
      },
      now: legacy.data.updatedAt,
    });
    migrated.createdAt = legacy.data.createdAt;
    return restorePromptDNA(JSON.stringify(migrated));
  }
  throw migrationError(`Unsupported Prompt DNA schema version: ${String(version)}.`);
}

function migrationError(message: string): BoundaryValidationError {
  return new BoundaryValidationError(message, [
    {
      code: "unsupported-schema-version",
      severity: "error",
      path: "/schemaVersion",
      message,
      source: "import",
      repairable: false,
    },
  ]);
}
