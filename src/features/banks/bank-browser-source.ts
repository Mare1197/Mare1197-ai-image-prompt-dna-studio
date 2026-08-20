import {
  BankCatalog,
  BankRegistry,
  coreBankManifests,
  StudioStorageBankUserStore,
  validateBankEntry,
  type BankEntry,
  type BankType,
} from "@studio/banks";
import {
  BrowserStudioStorage,
  IndexedDbStudioStorage,
} from "@studio/database";
import { StudioPromptDnaWorkspacePersistence } from "@/features/prompt-dna/prompt-dna-workspace-persistence";
import { LocalDatabase } from "@/infrastructure/local/database";
import {
  SubjectProfileLifecycleService,
  type AppliedSubjectProfile,
  type SavedSubjectProfile,
  type SubjectProfileKind,
} from "./subject-profile-lifecycle";

export interface BankCategorySummary {
  bank: BankType;
  category: string;
  version: number;
}

export interface UserBankEntryInput {
  displayName: string;
  description: string;
  promptFragment: string;
  shortTags: string[];
}

export interface BankBrowserSource {
  listCategories(): readonly BankCategorySummary[];
  loadCategory(bank: BankType, category: string): Promise<BankEntry[]>;
  setFavorite(entryId: string, favorite: boolean): Promise<void>;
  createUserEntry(
    template: BankEntry,
    input: UserBankEntryInput,
  ): Promise<BankEntry>;
  listSavedProfiles(
    kind: SubjectProfileKind,
  ): Promise<SavedSubjectProfile[]>;
  saveSubjectProfile(
    entry: BankEntry,
    exactIdentityLock: boolean,
  ): Promise<SavedSubjectProfile>;
  applySavedProfile(
    kind: SubjectProfileKind,
    profileId: string,
  ): Promise<AppliedSubjectProfile>;
}

export function createBrowserBankSource(
  storage: Storage = window.localStorage,
  openSubjectProfiles: () => Promise<SubjectProfileLifecycleService> =
    openBrowserSubjectProfiles,
): BankBrowserSource {
  const registry = new BankRegistry(coreBankManifests);
  const studioStorage = new BrowserStudioStorage(
    storage,
    "prompt-dna-studio:bank-browser",
  );
  const userStore = new StudioStorageBankUserStore(studioStorage);
  const catalog = new BankCatalog(registry, userStore);
  let subjectProfiles: Promise<SubjectProfileLifecycleService> | null = null;
  const profiles = () => {
    subjectProfiles ??= openSubjectProfiles();
    return subjectProfiles;
  };

  return {
    listCategories: () => registry.listManifests(),
    loadCategory: (bank, category) =>
      catalog.loadCategory(bank, category),
    setFavorite: (entryId, favorite) =>
      userStore.setFavorite(entryId, favorite),
    createUserEntry: async (template, input) => {
      const now = new Date().toISOString();
      const displayName = renderAsPlainText(input.displayName).trim();
      const description = renderAsPlainText(input.description).trim();
      const promptFragment = renderAsPlainText(input.promptFragment).trim();
      if (!displayName) throw new Error("A user entry name is required");
      if (!description) throw new Error("A user entry description is required");
      if (!promptFragment) {
        throw new Error("A user entry prompt fragment is required");
      }
      const templateWithData = template as BankEntry & {
        data: unknown;
      };
      const entry = validateBankEntry({
        ...structuredClone(templateWithData),
        id: `user-${template.bank}-${slug(displayName)}-${crypto.randomUUID()}`,
        name: slug(displayName),
        displayName,
        description,
        promptFragment,
        shortTags: input.shortTags
          .map((tag) => renderAsPlainText(tag).trim())
          .filter(Boolean),
        aliases: [],
        compatibleItems: [],
        conflictingItems: [],
        isUserCreated: true,
        isFavorite: false,
        version: 1,
        createdAt: now,
        updatedAt: now,
        data: structuredClone(templateWithData.data),
      });
      await userStore.saveMany([entry], "reject");
      return entry;
    },
    listSavedProfiles: async (kind) =>
      (await profiles()).listSavedProfiles(kind),
    saveSubjectProfile: async (entry, exactIdentityLock) =>
      (await profiles()).saveBankEntryProfile(entry, {
        exactIdentityLock,
      }),
    applySavedProfile: async (kind, profileId) =>
      (await profiles()).applySavedProfile(kind, profileId),
  };
}

async function openBrowserSubjectProfiles(): Promise<SubjectProfileLifecycleService> {
  const database = new LocalDatabase();
  const storage = await IndexedDbStudioStorage.open(database);
  return new SubjectProfileLifecycleService(
    storage,
    new StudioPromptDnaWorkspacePersistence(storage),
  );
}

function slug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function renderAsPlainText(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}
