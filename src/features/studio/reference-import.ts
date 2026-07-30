import { createReferenceAsset } from "@/features/assets/local-assets";
import type { SelectedReference } from "./studio-store";

export interface ReferenceImportResult {
  errors: string[];
  references: SelectedReference[];
}

export async function importReferenceFiles(
  files: Iterable<File> | null,
): Promise<ReferenceImportResult> {
  const actualFiles = Array.from(files ?? []);
  const settled = await Promise.allSettled(
    actualFiles.map(async (file) => {
      const saved = await createReferenceAsset(file);
      return {
        assetId: saved.assetId,
        versionId: saved.versionId,
        title: saved.title,
        role: "generalInspiration",
      } satisfies SelectedReference;
    }),
  );

  const references: SelectedReference[] = [];
  const errors: string[] = [];
  settled.forEach((result) => {
    if (result.status === "fulfilled") {
      references.push(result.value);
      return;
    }
    errors.push(
      result.reason instanceof Error
        ? result.reason.message
        : "A reference image could not be imported.",
    );
  });

  return { errors, references };
}

export function mergeSelectedReferences(
  current: readonly SelectedReference[],
  imported: readonly SelectedReference[],
): SelectedReference[] {
  const knownVersionIds = new Set(current.map((item) => item.versionId));
  return [
    ...current,
    ...imported.filter((item) => !knownVersionIds.has(item.versionId)),
  ];
}
