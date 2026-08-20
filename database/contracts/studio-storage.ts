import type { StudioRepository } from "./repository";
import type { StudioDatabaseSnapshot } from "../schema/records";

export interface StorageCapabilities {
  durable: boolean;
  transactional: boolean;
  structuredQueries: boolean;
  maxMetadataBytes: number | null;
}

export interface StudioStorageRepositories {
  projects: StudioRepository<"project">;
  prompts: StudioRepository<"prompt">;
  promptVersions: StudioRepository<"prompt-version">;
  promptDna: StudioRepository<"prompt-dna">;
  banks: StudioRepository<"bank">;
  presets: StudioRepository<"preset">;
  characters: StudioRepository<"character">;
  creatures: StudioRepository<"creature">;
  vehicles: StudioRepository<"vehicle">;
  references: StudioRepository<"reference">;
  results: StudioRepository<"result">;
  workflows: StudioRepository<"workflow">;
  settings: StudioRepository<"settings">;
  audit: StudioRepository<"audit">;
}

export interface StudioStorage extends StudioStorageRepositories {
  readonly capabilities: StorageCapabilities;
  transaction<T>(work: (storage: StudioStorage) => Promise<T>): Promise<T>;
  snapshot(): Promise<StudioDatabaseSnapshot>;
  restore(
    snapshot: StudioDatabaseSnapshot,
    mode: "merge" | "replace",
  ): Promise<void>;
}
