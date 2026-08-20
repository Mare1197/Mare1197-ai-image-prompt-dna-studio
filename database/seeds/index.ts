import type { JsonValue } from "../../packages/shared-types/src";
import type { StudioStorage } from "../contracts/studio-storage";
import type { BankRecord } from "../schema/records";

export interface StudioSeed {
  id: string;
  version: number;
  category: string;
  records: BankRecord[];
}

export async function applyStudioSeed(
  storage: StudioStorage,
  seed: StudioSeed,
  now = new Date().toISOString(),
): Promise<"applied" | "already-applied"> {
  const markerId = `seed:${seed.id}:${seed.version}`;
  if (await storage.settings.get(markerId)) return "already-applied";

  await storage.transaction(async (transaction) => {
    for (const record of seed.records) {
      const existing = await transaction.banks.get(record.id);
      if (existing) {
        if (
          existing.source !== "built-in-metadata" ||
          JSON.stringify(existing) !== JSON.stringify(record)
        ) {
          throw new Error(`Seed conflict for bank record ${record.id}`);
        }
        continue;
      }
      await transaction.banks.save(record);
    }
    const markerData: JsonValue = {
      seedId: seed.id,
      version: seed.version,
      category: seed.category,
    };
    await transaction.settings.save({
      id: markerId,
      kind: "settings",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      name: markerId,
      data: markerData,
    });
  });
  return "applied";
}
