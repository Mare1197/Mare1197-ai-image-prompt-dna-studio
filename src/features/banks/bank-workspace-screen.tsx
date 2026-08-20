"use client";

import { AppShell } from "@/components/layout/app-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type BankEntryInteractionState,
  useWorkspaceStore,
} from "@/features/workspace/workspace-store";
import type { BankEntry, BankType } from "@studio/banks";
import {
  Ban,
  Boxes,
  Check,
  Heart,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  UserPlus,
  UserRound,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  createBrowserBankSource,
  type BankBrowserSource,
  type BankCategorySummary,
} from "./bank-browser-source";
import type {
  SavedSubjectProfile,
  SubjectProfileKind,
} from "./subject-profile-lifecycle";

interface BankWorkspaceScreenProps {
  initialBank?: string;
  source?: BankBrowserSource;
}

export function BankWorkspaceScreen({
  initialBank,
  source: suppliedSource,
}: BankWorkspaceScreenProps) {
  const [source, setSource] = useState<BankBrowserSource | null>(
    suppliedSource ?? null,
  );
  const [categories, setCategories] = useState<readonly BankCategorySummary[]>(
    () => suppliedSource?.listCategories() ?? [],
  );
  const [bankOverride, setBankOverride] = useState<BankType | null>(() =>
    isBankType(initialBank) ? initialBank : null,
  );
  const [entries, setEntries] = useState<BankEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [savedProfiles, setSavedProfiles] = useState<SavedSubjectProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const bankEntryStates = useWorkspaceStore(
    (state) => state.bankEntryStates,
  );
  const setBankEntryState = useWorkspaceStore(
    (state) => state.setBankEntryState,
  );
  const bankBrowserFilters = useWorkspaceStore(
    (state) => state.bankBrowserFilters,
  );
  const setBankBrowserFilters = useWorkspaceStore(
    (state) => state.setBankBrowserFilters,
  );
  const activeBank =
    bankOverride ??
    (isBankType(bankBrowserFilters.activeBank)
      ? bankBrowserFilters.activeBank
      : "style");
  const requestedCategory =
    bankBrowserFilters.activeBank === activeBank
      ? bankBrowserFilters.activeCategory
      : "";
  const {
    query,
    favoritesOnly,
    userOnly,
  } = bankBrowserFilters;
  const profileKind: SubjectProfileKind | null =
    activeBank === "character"
      ? "character"
      : activeBank === "creature"
        ? "creature"
        : null;

  useEffect(() => {
    if (source) return;
    const timeout = window.setTimeout(() => {
      try {
        const nextSource = createBrowserBankSource();
        setSource(nextSource);
        setCategories(nextSource.listCategories());
      } catch (error) {
        setLoading(false);
        setMessage(
          error instanceof Error
            ? error.message
            : "The bank browser could not start.",
        );
      }
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [source]);

  const bankCategories = useMemo(
    () =>
      categories.filter((category) => category.bank === activeBank),
    [activeBank, categories],
  );

  const activeCategory =
    bankCategories.find(
      (category) => category.category === requestedCategory,
    )?.category ??
    bankCategories[0]?.category ??
    "";

  const loadEntries = useCallback(async () => {
    if (!source || !activeCategory) return;
    setLoading(true);
    setMessage(null);
    try {
      setEntries(await source.loadCategory(activeBank, activeCategory));
    } catch (error) {
      setEntries([]);
      setMessage(
        error instanceof Error
          ? error.message
          : "This bank category could not load.",
      );
    } finally {
      setLoading(false);
    }
  }, [activeBank, activeCategory, source]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadEntries();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadEntries]);

  const loadSavedProfiles = useCallback(async () => {
    if (!source || !profileKind) {
      setSavedProfiles([]);
      return;
    }
    setProfilesLoading(true);
    try {
      setSavedProfiles(await source.listSavedProfiles(profileKind));
    } catch (error) {
      setSavedProfiles([]);
      setMessage(
        error instanceof Error
          ? error.message
          : "Saved subject profiles could not load.",
      );
    } finally {
      setProfilesLoading(false);
    }
  }, [profileKind, source]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadSavedProfiles();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadSavedProfiles]);

  const visibleEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("en");
    return entries.filter(
      (entry) =>
        (!favoritesOnly || entry.isFavorite) &&
        (!userOnly || entry.isUserCreated) &&
        (!normalizedQuery ||
          [
            entry.displayName,
            entry.description,
            entry.promptFragment ?? "",
            ...entry.aliases,
            ...entry.shortTags,
          ]
            .join(" ")
            .toLocaleLowerCase("en")
            .includes(normalizedQuery)),
    );
  }, [entries, favoritesOnly, query, userOnly]);

  const selectedEntries = Object.values(bankEntryStates).filter(
    (state) => state === "selected" || state === "locked",
  ).length;

  const chooseEntryState = (
    entryId: string,
    interactionState: BankEntryInteractionState,
  ) => {
    setBankEntryState(
      entryId,
      bankEntryStates[entryId] === interactionState
        ? null
        : interactionState,
    );
  };

  const toggleFavorite = async (entry: BankEntry) => {
    if (!source) return;
    setBusyEntryId(entry.id);
    try {
      await source.setFavorite(entry.id, !entry.isFavorite);
      await loadEntries();
      setMessage(
        entry.isFavorite
          ? `${entry.displayName} removed from favorites.`
          : `${entry.displayName} added to favorites.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Favorite status could not be saved.",
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  const saveSubjectProfile = async (entry: BankEntry) => {
    if (!source || !profileKind) return;
    setBusyEntryId(`profile:${entry.id}`);
    try {
      const exactIdentityLock = bankEntryStates[entry.id] === "locked";
      const profile = await source.saveSubjectProfile(
        entry,
        exactIdentityLock,
      );
      await loadSavedProfiles();
      setMessage(
        `${profile.name} saved to the ${profile.kind} repository${
          profile.exactIdentityLock ? " with an exact identity lock" : ""
        }.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The subject profile could not be saved.",
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  const applySavedProfile = async (profile: SavedSubjectProfile) => {
    if (!source) return;
    setBusyEntryId(`apply:${profile.id}`);
    try {
      const applied = await source.applySavedProfile(profile.kind, profile.id);
      setMessage(
        `${profile.name} added to active Prompt DNA as ${applied.addedEntityId}. Existing subjects and locks were preserved.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The saved profile could not be added to Prompt DNA.",
      );
    } finally {
      setBusyEntryId(null);
    }
  };

  return (
    <AppShell
      activeArea="Banks"
      contextPanel={
        <BankCategoryPanel
          activeBank={activeBank}
          activeCategory={activeCategory}
          categories={categories}
          onBankChange={(bank) => {
            setBankOverride(bank);
            setBankBrowserFilters({
              activeBank: bank,
              activeCategory: "",
            });
          }}
          onCategoryChange={(category) =>
            setBankBrowserFilters({
              activeBank,
              activeCategory: category,
            })
          }
        />
      }
      contextPanelLabel="Bank categories"
    >
      <main className="bank-workspace" aria-labelledby="bank-workspace-title">
        <header className="bank-workspace-header">
          <div>
            <p className="eyebrow">Structured Prompt DNA ingredients</p>
            <h1 id="bank-workspace-title">Modular bank browser</h1>
            <p>
              Search one lazily loaded category at a time. Click to select,
              modifier-click to lock, or right-click to exclude.
            </p>
          </div>
          <div className="bank-workspace-summary">
            <span>
              <Boxes aria-hidden="true" size={15} />
              {activeBank} / {humanize(activeCategory)}
            </span>
            <span>{selectedEntries} selected or locked</span>
            <button
              disabled={entries.length === 0}
              onClick={() => setEditorOpen(true)}
              type="button"
            >
              <Plus aria-hidden="true" size={15} />
              New user entry
            </button>
          </div>
        </header>

        <section className="bank-toolbar" aria-label="Bank search and filters">
          <label className="bank-search">
            <Search aria-hidden="true" size={16} />
            <span className="sr-only">Search current bank category</span>
            <input
              onChange={(event) =>
                setBankBrowserFilters({ query: event.target.value })
              }
              placeholder={`Search ${humanize(activeCategory) || activeBank}`}
              type="search"
              value={query}
            />
          </label>
          <div>
            <button
              aria-pressed={favoritesOnly}
              onClick={() =>
                setBankBrowserFilters({ favoritesOnly: !favoritesOnly })
              }
              type="button"
            >
              <Heart aria-hidden="true" size={14} />
              Favorites
            </button>
            <button
              aria-pressed={userOnly}
              onClick={() =>
                setBankBrowserFilters({ userOnly: !userOnly })
              }
              type="button"
            >
              <UserRound aria-hidden="true" size={14} />
              My entries
            </button>
          </div>
        </section>

        {message ? (
          <p className="bank-workspace-message" role="status">
            {message}
          </p>
        ) : null}

        {profileKind ? (
          <SavedSubjectProfiles
            busyEntryId={busyEntryId}
            kind={profileKind}
            loading={profilesLoading}
            profiles={savedProfiles}
            onApply={applySavedProfile}
          />
        ) : null}

        {loading ? (
          <div className="bank-loading" role="status">
            <LoaderCircle aria-hidden="true" className="spin" size={21} />
            Loading {humanize(activeCategory) || activeBank}…
          </div>
        ) : visibleEntries.length > 0 ? (
          <div className="bank-entry-grid" aria-live="polite">
            {visibleEntries.map((entry) => {
              const interactionState = bankEntryStates[entry.id] ?? null;
              return (
                <article
                  className="bank-entry-card"
                  data-interaction-state={interactionState ?? "idle"}
                  key={entry.id}
                  onClick={(event) =>
                    chooseEntryState(
                      entry.id,
                      event.ctrlKey || event.metaKey
                        ? "locked"
                        : "selected",
                    )
                  }
                  onContextMenu={(event) => {
                    event.preventDefault();
                    chooseEntryState(entry.id, "excluded");
                  }}
                >
                  <header>
                    <span>{humanize(entry.category)}</span>
                    {entry.isUserCreated ? <small>My entry</small> : null}
                    {interactionState ? (
                      <strong data-state={interactionState}>
                        {interactionState === "locked" ? (
                          <LockKeyhole aria-hidden="true" size={12} />
                        ) : interactionState === "excluded" ? (
                          <Ban aria-hidden="true" size={12} />
                        ) : (
                          <Check aria-hidden="true" size={12} />
                        )}
                        {humanize(interactionState)}
                      </strong>
                    ) : null}
                  </header>
                  <h2>{entry.displayName}</h2>
                  <p>{entry.description}</p>
                  <div className="bank-entry-tags">
                    {entry.shortTags.slice(0, 4).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  {profileKind ? (
                    <button
                      className="bank-profile-save"
                      disabled={busyEntryId === `profile:${entry.id}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        void saveSubjectProfile(entry);
                      }}
                      type="button"
                    >
                      {busyEntryId === `profile:${entry.id}` ? (
                        <LoaderCircle
                          aria-hidden="true"
                          className="spin"
                          size={14}
                        />
                      ) : (
                        <Save aria-hidden="true" size={14} />
                      )}
                      Save {profileKind} profile
                      {interactionState === "locked"
                        ? " with exact identity"
                        : ""}
                    </button>
                  ) : null}
                  <footer>
                    <div aria-label={`${entry.displayName} selection controls`}>
                      <button
                        aria-label={`Select ${entry.displayName}`}
                        aria-pressed={interactionState === "selected"}
                        onClick={(event) => {
                          event.stopPropagation();
                          chooseEntryState(entry.id, "selected");
                        }}
                        type="button"
                      >
                        <Check aria-hidden="true" size={14} />
                      </button>
                      <button
                        aria-label={`Lock ${entry.displayName}`}
                        aria-pressed={interactionState === "locked"}
                        onClick={(event) => {
                          event.stopPropagation();
                          chooseEntryState(entry.id, "locked");
                        }}
                        type="button"
                      >
                        <LockKeyhole aria-hidden="true" size={14} />
                      </button>
                      <button
                        aria-label={`Exclude ${entry.displayName}`}
                        aria-pressed={interactionState === "excluded"}
                        onClick={(event) => {
                          event.stopPropagation();
                          chooseEntryState(entry.id, "excluded");
                        }}
                        type="button"
                      >
                        <Ban aria-hidden="true" size={14} />
                      </button>
                    </div>
                    <button
                      aria-label={`${entry.isFavorite ? "Remove" : "Add"} ${entry.displayName} ${entry.isFavorite ? "from" : "to"} favorites`}
                      aria-pressed={entry.isFavorite}
                      disabled={busyEntryId === entry.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void toggleFavorite(entry);
                      }}
                      type="button"
                    >
                      <Heart aria-hidden="true" size={14} />
                      <span>
                        {entry.isFavorite ? "Favorited" : "Favorite"}
                      </span>
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bank-empty">
            <SlidersHorizontal aria-hidden="true" size={24} />
            <h2>No entries match these filters</h2>
            <p>Clear search, Favorites, or My entries to restore the list.</p>
          </div>
        )}
      </main>

      <UserEntryEditor
        entries={entries}
        open={editorOpen}
        source={source}
        onCreated={async (entry) => {
          setEditorOpen(false);
          await loadEntries();
          setMessage(`${entry.displayName} saved as a user-created entry.`);
        }}
        onOpenChange={setEditorOpen}
      />
    </AppShell>
  );
}

function SavedSubjectProfiles({
  busyEntryId,
  kind,
  loading,
  profiles,
  onApply,
}: {
  busyEntryId: string | null;
  kind: SubjectProfileKind;
  loading: boolean;
  profiles: SavedSubjectProfile[];
  onApply: (profile: SavedSubjectProfile) => Promise<void>;
}) {
  const titleId = `saved-${kind}-profiles`;
  return (
    <section className="bank-saved-profiles" aria-labelledby={titleId}>
      <header>
        <div>
          <p className="eyebrow">Dedicated repository</p>
          <h2 id={titleId}>Saved {humanize(kind)} profiles</h2>
        </div>
        <span>{profiles.length} saved</span>
      </header>
      <p>
        Save a structured profile from any card. Lock the card first to carry
        an exact identity lock. Adding a saved profile appends it to active
        Prompt DNA without replacing existing humans, creatures, or locks.
      </p>
      {loading ? (
        <div className="bank-profile-loading" role="status">
          <LoaderCircle aria-hidden="true" className="spin" size={15} />
          Reloading saved profiles…
        </div>
      ) : profiles.length > 0 ? (
        <div className="bank-saved-profile-list">
          {profiles.map((profile) => (
            <article key={profile.id}>
              <div>
                <strong>{profile.name}</strong>
                <span>
                  {profile.exactIdentityLock
                    ? "Exact identity · "
                    : "Flexible identity · "}
                  revision {profile.revision}
                </span>
              </div>
              <button
                disabled={busyEntryId === `apply:${profile.id}`}
                onClick={() => void onApply(profile)}
                type="button"
              >
                {busyEntryId === `apply:${profile.id}` ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="spin"
                    size={14}
                  />
                ) : (
                  <UserPlus aria-hidden="true" size={14} />
                )}
                Add to Prompt DNA
              </button>
            </article>
          ))}
        </div>
      ) : (
        <p className="bank-saved-profiles-empty">
          No saved {kind} profiles yet. Choose a bank entry below and save it.
        </p>
      )}
    </section>
  );
}

function BankCategoryPanel({
  activeBank,
  activeCategory,
  categories,
  onBankChange,
  onCategoryChange,
}: {
  activeBank: BankType;
  activeCategory: string;
  categories: readonly BankCategorySummary[];
  onBankChange: (bank: BankType) => void;
  onCategoryChange: (category: string) => void;
}) {
  const groups = useMemo(() => {
    const result = new Map<BankType, BankCategorySummary[]>();
    for (const category of categories) {
      const current = result.get(category.bank) ?? [];
      current.push(category);
      result.set(category.bank, current);
    }
    return Array.from(result.entries()).sort(([left], [right]) =>
      left.localeCompare(right),
    );
  }, [categories]);

  return (
    <div className="bank-category-panel">
      <p>
        Categories are loaded only when selected; the full bank corpus never
        enters the workspace at once.
      </p>
      <div className="bank-type-list" aria-label="Bank types">
        {groups.map(([bank, bankCategories]) => (
          <button
            aria-pressed={activeBank === bank}
            key={bank}
            onClick={() => onBankChange(bank)}
            type="button"
          >
            <span>{humanize(bank)}</span>
            <small>{bankCategories.length}</small>
          </button>
        ))}
      </div>
      <div className="bank-category-list" aria-label="Categories">
        <h2>{humanize(activeBank)} categories</h2>
        {groups
          .find(([bank]) => bank === activeBank)?.[1]
          .map((category) => (
            <button
              aria-pressed={category.category === activeCategory}
              key={category.category}
              onClick={() => onCategoryChange(category.category)}
              type="button"
            >
              <span>{humanize(category.category)}</span>
              <small>v{category.version}</small>
            </button>
          ))}
      </div>
    </div>
  );
}

function UserEntryEditor({
  entries,
  open,
  source,
  onCreated,
  onOpenChange,
}: {
  entries: BankEntry[];
  open: boolean;
  source: BankBrowserSource | null;
  onCreated: (entry: BankEntry) => Promise<void> | void;
  onOpenChange: (open: boolean) => void;
}) {
  const [templateId, setTemplateId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [promptFragment, setPromptFragment] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const template =
    entries.find((entry) => entry.id === templateId) ?? entries[0] ?? null;

  const reset = () => {
    setTemplateId("");
    setDisplayName("");
    setDescription("");
    setPromptFragment("");
    setTags("");
    setError(null);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) reset();
      }}
    >
      <DialogContent className="bank-entry-editor">
        <DialogTitle>Create a user bank entry</DialogTitle>
        <DialogDescription>
          Start from a compatible entry shape, then save your own plain-text
          name, description, prompt fragment, and tags.
        </DialogDescription>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!source || !template) return;
            setSaving(true);
            setError(null);
            try {
              const entry = await source.createUserEntry(template, {
                displayName,
                description,
                promptFragment,
                shortTags: tags
                  .split(",")
                  .map((tag) => tag.trim())
                  .filter(Boolean),
              });
              reset();
              await onCreated(entry);
            } catch (caught) {
              setError(
                caught instanceof Error
                  ? caught.message
                  : "The user entry could not be saved.",
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          <label>
            <span>Compatible template</span>
            <select
              onChange={(event) => setTemplateId(event.target.value)}
              value={template?.id ?? ""}
            >
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.displayName}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Name</span>
            <input
              maxLength={256}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              value={displayName}
            />
          </label>
          <label>
            <span>Description</span>
            <textarea
              maxLength={1200}
              onChange={(event) => setDescription(event.target.value)}
              required
              rows={3}
              value={description}
            />
          </label>
          <label>
            <span>Prompt fragment</span>
            <textarea
              maxLength={1200}
              onChange={(event) => setPromptFragment(event.target.value)}
              required
              rows={3}
              value={promptFragment}
            />
          </label>
          <label>
            <span>Tags</span>
            <input
              onChange={(event) => setTags(event.target.value)}
              placeholder="editorial, teal, controlled"
              value={tags}
            />
          </label>
          {error ? (
            <p className="bank-editor-error" role="alert">
              {error}
            </p>
          ) : null}
          <footer>
            <button
              onClick={() => onOpenChange(false)}
              type="button"
            >
              Cancel
            </button>
            <button
              disabled={
                saving ||
                !template ||
                !displayName.trim() ||
                !description.trim() ||
                !promptFragment.trim()
              }
              type="submit"
            >
              {saving ? "Saving…" : "Save user entry"}
            </button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function humanize(value: string): string {
  return value
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toLocaleUpperCase("en"));
}

function isBankType(value: unknown): value is BankType {
  return typeof value === "string" && [
    "style",
    "effect",
    "combination",
    "location",
    "camera",
    "lighting",
    "palette",
    "mood",
    "material",
    "wardrobe",
    "character",
    "creature",
    "vehicle",
    "wrap",
    "livery",
    "decal",
    "pose",
    "preset",
    "reframing",
    "alias",
  ].includes(value);
}
