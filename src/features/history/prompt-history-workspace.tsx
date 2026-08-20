"use client";

import {
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  GitBranch,
  Heart,
  History,
  List,
  LoaderCircle,
  RotateCcw,
  Search,
  Star,
  Workflow,
} from "lucide-react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppShell } from "@/components/layout/app-shell";
import type {
  HistoryDiff,
  HistoryTreeNode,
  PromptHistoryVersion,
} from "../../../packages/prompt-history/src";
import type {
  PromptId,
  PromptVersionId,
} from "../../../packages/shared-types/src";
import {
  openIndexedDbPromptHistoryWorkspaceSource,
  type HistoryVersionFilter,
  type PromptHistoryGroup,
  type PromptHistoryWorkspaceSnapshot,
  type PromptHistoryWorkspaceSource,
} from "./prompt-history-source";
import { useWorkspaceStore } from "@/features/workspace/workspace-store";
import styles from "./prompt-history-workspace.module.css";

type HistoryView = "tree" | "timeline" | "list";

interface Selection {
  promptId: PromptId;
  storageId: PromptVersionId;
}

interface AnnotationDraft {
  title?: string;
  notes?: string;
}

interface PromptHistoryWorkspaceProps {
  source?: PromptHistoryWorkspaceSource;
}

const EMPTY_SNAPSHOT: PromptHistoryWorkspaceSnapshot = {
  groups: [],
  versionCount: 0,
};

export function PromptHistoryWorkspace({
  source: injectedSource,
}: PromptHistoryWorkspaceProps) {
  const [source, setSource] = useState<PromptHistoryWorkspaceSource | null>(
    injectedSource ?? null,
  );
  const [snapshot, setSnapshot] =
    useState<PromptHistoryWorkspaceSnapshot>(EMPTY_SNAPSHOT);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [compareStorageId, setCompareStorageId] =
    useState<PromptVersionId | null>(null);
  const [diff, setDiff] = useState<HistoryDiff | null>(null);
  const historyBrowserFilters = useWorkspaceStore(
    (state) => state.historyBrowserFilters,
  );
  const setHistoryBrowserFilters = useWorkspaceStore(
    (state) => state.setHistoryBrowserFilters,
  );
  const view = historyBrowserFilters.view as HistoryView;
  const search = historyBrowserFilters.search;
  const deferredSearch = useDeferredValue(search);
  const versionFilter =
    historyBrowserFilters.versionFilter as HistoryVersionFilter;
  const minimumRating = historyBrowserFilters.minimumRating;
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [annotationDrafts, setAnnotationDrafts] = useState<
    Record<string, AnnotationDraft>
  >({});
  const [exportText, setExportText] = useState<string | null>(null);

  useEffect(() => {
    if (injectedSource) return;
    let cancelled = false;
    void openIndexedDbPromptHistoryWorkspaceSource()
      .then((opened) => {
        if (!cancelled) setSource(opened);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMessage(errorMessage(error));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [injectedSource]);

  const refresh = useCallback(async () => {
    if (!source) return;
    try {
      const next = await source.load({
        search: deferredSearch,
        versionFilter,
        minimumRating: minimumRating || undefined,
      });
      setSnapshot(next);
      setSelection((current) => {
        if (
          current &&
          findVersion(next, current.promptId, current.storageId)
        ) {
          return current;
        }
        const firstActive = next.groups
          .flatMap((group) =>
            group.versions.map((version) => ({ group, version })),
          )
          .find(({ version }) => version.isActive);
        const fallback =
          firstActive ??
          (next.groups[0]?.versions[0]
            ? { group: next.groups[0], version: next.groups[0].versions[0] }
            : null);
        return fallback
          ? {
              promptId: fallback.group.prompt.promptId,
              storageId: fallback.version.storageId,
            }
          : null;
      });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [deferredSearch, minimumRating, source, versionFilter]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timeout);
  }, [refresh]);

  const selectedGroup = useMemo(
    () =>
      selection
        ? snapshot.groups.find(
            (group) => group.prompt.promptId === selection.promptId,
          ) ?? null
        : null,
    [selection, snapshot.groups],
  );
  const selectedVersion = useMemo(
    () =>
      selection && selectedGroup
        ? selectedGroup.versions.find(
            (version) => version.storageId === selection.storageId,
          ) ?? null
        : null,
    [selectedGroup, selection],
  );
  const compareVersion = useMemo(
    () =>
      compareStorageId && selectedGroup
        ? selectedGroup.versions.find(
            (version) => version.storageId === compareStorageId,
          ) ?? null
        : null,
    [compareStorageId, selectedGroup],
  );

  useEffect(() => {
    if (
      !source ||
      !selection ||
      !selectedVersion ||
      !compareStorageId ||
      compareStorageId === selectedVersion.storageId
    ) {
      return;
    }
    let cancelled = false;
    void source
      .diff(selection.promptId, compareStorageId, selectedVersion.storageId)
      .then((value) => {
        if (!cancelled) setDiff(value);
      })
      .catch((error: unknown) => {
        if (!cancelled) setMessage(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [
    compareStorageId,
    selectedVersion,
    selection,
    source,
  ]);

  const selectVersion = (
    group: PromptHistoryGroup,
    version: PromptHistoryVersion,
  ) => {
    setSelection({
      promptId: group.prompt.promptId,
      storageId: version.storageId,
    });
    setCompareStorageId(
      version.parentStorageId ??
        group.versions.find(
          (candidate) => candidate.storageId !== version.storageId,
        )?.storageId ??
        null,
    );
    setDiff(null);
    setMessage(null);
  };

  const runVersionAction = async (
    action: (
      activeSource: PromptHistoryWorkspaceSource,
      activeSelection: Selection,
    ) => Promise<PromptHistoryVersion>,
    success: string,
  ) => {
    if (!source || !selection) return;
    setActionBusy(true);
    try {
      const version = await action(source, selection);
      await refresh();
      setSelection({
        promptId: version.promptId,
        storageId: version.storageId,
      });
      setCompareStorageId(version.parentStorageId);
      setDiff(null);
      setMessage(success);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setActionBusy(false);
    }
  };

  const annotate = async (
    changes: Parameters<PromptHistoryWorkspaceSource["annotate"]>[2],
    success: string,
  ) => {
    if (!source || !selection) return;
    setActionBusy(true);
    try {
      await source.annotate(
        selection.promptId,
        selection.storageId,
        changes,
      );
      await refresh();
      setMessage(success);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setActionBusy(false);
    }
  };

  const exportHistory = async () => {
    if (!source || !selection) return;
    setActionBusy(true);
    try {
      const exported = await source.export(selection.promptId);
      setExportText(JSON.stringify(exported, null, 2));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setActionBusy(false);
    }
  };

  const selectedDraft = selectedVersion
    ? annotationDrafts[selectedVersion.storageId] ?? {}
    : {};

  return (
    <AppShell activeArea="History">
      <main className={styles.workspace}>
        <header className={styles.header}>
          <div>
            <div className={styles.titleLine}>
              <History aria-hidden="true" size={22} />
              <h1>Prompt history</h1>
            </div>
            <p>
              Trace original prompts, major versions, and named branches
              without rewriting their parents.
            </p>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.count}>
              {snapshot.versionCount} version
              {snapshot.versionCount === 1 ? "" : "s"}
            </span>
            <a className={styles.secondaryButton} href="/library">
              Legacy asset history
            </a>
            <button
              className={styles.secondaryButton}
              disabled={!selection || actionBusy}
              onClick={() => void exportHistory()}
              type="button"
            >
              <Download aria-hidden="true" size={15} />
              Export JSON
            </button>
          </div>
        </header>

        {message ? (
          <p className={styles.message} role="status">
            {message}
          </p>
        ) : null}

        <section aria-label="History controls" className={styles.toolbar}>
          <label className={styles.search}>
            <Search aria-hidden="true" size={15} />
            <span className="sr-only">Search prompt history</span>
            <input
              onChange={(event) =>
                setHistoryBrowserFilters({ search: event.target.value })
              }
              placeholder="Search prompts, titles, notes, or versions"
              type="search"
              value={search}
            />
          </label>
          <label>
            <span>Version type</span>
            <select
              aria-label="Filter history by version type"
              onChange={(event) =>
                setHistoryBrowserFilters({
                  versionFilter: event.target
                    .value as HistoryVersionFilter,
                })
              }
              value={versionFilter}
            >
              <option value="all">All versions</option>
              <option value="original">Original 0P</option>
              <option value="major">Major versions</option>
              <option value="branch">Branches</option>
              <option value="favorite">Favorites</option>
            </select>
          </label>
          <label>
            <span>Minimum rating</span>
            <select
              aria-label="Filter history by minimum rating"
              onChange={(event) =>
                setHistoryBrowserFilters({
                  minimumRating: Number(event.target.value) as
                    | 0
                    | 1
                    | 2
                    | 3
                    | 4
                    | 5,
                })
              }
              value={minimumRating}
            >
              <option value={0}>Any rating</option>
              {[1, 2, 3, 4, 5].map((rating) => (
                <option key={rating} value={rating}>
                  {rating}+ stars
                </option>
              ))}
            </select>
          </label>
          <div aria-label="History relationship view" className={styles.viewToggle}>
            <ViewButton
              active={view === "tree"}
              icon={<GitBranch aria-hidden="true" size={14} />}
              label="Tree"
              onClick={() => setHistoryBrowserFilters({ view: "tree" })}
            />
            <ViewButton
              active={view === "timeline"}
              icon={<Clock3 aria-hidden="true" size={14} />}
              label="Timeline"
              onClick={() => setHistoryBrowserFilters({ view: "timeline" })}
            />
            <ViewButton
              active={view === "list"}
              icon={<List aria-hidden="true" size={14} />}
              label="List"
              onClick={() => setHistoryBrowserFilters({ view: "list" })}
            />
          </div>
        </section>

        <div className={styles.mainGrid}>
          <aside aria-label="Prompt version relationships" className={styles.relationships}>
            {loading ? (
              <div className={styles.loading} role="status">
                <LoaderCircle aria-hidden="true" size={18} />
                Loading local history…
              </div>
            ) : snapshot.groups.length > 0 ? (
              snapshot.groups.map((group) => (
                <HistoryGroupView
                  group={group}
                  key={group.prompt.id}
                  onSelect={selectVersion}
                  selectedStorageId={selection?.storageId ?? null}
                  view={view}
                />
              ))
            ) : (
              <div className={styles.empty}>
                <Workflow aria-hidden="true" size={22} />
                <h2>No matching Prompt DNA history</h2>
                <p>
                  Build DNA and create a variation to start an immutable
                  history tree.
                </p>
                <a href="/prompt-dna">Open Prompt DNA</a>
              </div>
            )}
          </aside>

          <section aria-label="Selected prompt version" className={styles.detail}>
            {selectedVersion && selectedGroup ? (
              <>
                <header className={styles.detailHeader}>
                  <div>
                    <div className={styles.versionIdentity}>
                      <span>{selectedVersion.versionId}</span>
                      {selectedVersion.isActive ? (
                        <strong>
                          <Check aria-hidden="true" size={13} />
                          Active
                        </strong>
                      ) : null}
                    </div>
                    <h2>{selectedVersion.title}</h2>
                    <p>
                      {selectedVersion.parentVersionId
                        ? `Child of ${selectedVersion.parentVersionId}`
                        : "Root of this prompt history"}
                      {" · "}
                      {formatDate(selectedVersion.createdAt)}
                    </p>
                  </div>
                  <div className={styles.detailActions}>
                    <button
                      disabled={selectedVersion.isActive || actionBusy}
                      onClick={() =>
                        void runVersionAction(
                          (activeSource, activeSelection) =>
                            activeSource.setActive(
                              activeSelection.promptId,
                              activeSelection.storageId,
                            ),
                          `${selectedVersion.versionId} is now active.`,
                        )
                      }
                      type="button"
                    >
                      <Check aria-hidden="true" size={14} />
                      Load active
                    </button>
                    <button
                      disabled={actionBusy}
                      onClick={() =>
                        void runVersionAction(
                          (activeSource, activeSelection) =>
                            activeSource.restore(
                              activeSelection.promptId,
                              activeSelection.storageId,
                            ),
                          "Restored as a new append-only major version.",
                        )
                      }
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" size={14} />
                      Restore
                    </button>
                    <button
                      disabled={actionBusy}
                      onClick={() =>
                        void runVersionAction(
                          (activeSource, activeSelection) =>
                            activeSource.duplicate(
                              activeSelection.promptId,
                              activeSelection.storageId,
                            ),
                          "Duplicated as a new child branch.",
                        )
                      }
                      type="button"
                    >
                      <Copy aria-hidden="true" size={14} />
                      Duplicate
                    </button>
                  </div>
                </header>

                <div className={styles.metadataGrid}>
                  <label>
                    <span>Version title</span>
                    <input
                      onChange={(event) =>
                        setAnnotationDrafts((current) => ({
                          ...current,
                          [selectedVersion.storageId]: {
                            ...current[selectedVersion.storageId],
                            title: event.target.value,
                          },
                        }))
                      }
                      value={selectedDraft.title ?? selectedVersion.title}
                    />
                  </label>
                  <div className={styles.rating}>
                    <span>Rating</span>
                    <div>
                      {[1, 2, 3, 4, 5].map((rating) => (
                        <button
                          aria-label={`Rate ${rating} stars`}
                          aria-pressed={selectedVersion.rating === rating}
                          disabled={actionBusy}
                          key={rating}
                          onClick={() =>
                            void annotate(
                              {
                                rating: rating as 1 | 2 | 3 | 4 | 5,
                              },
                              `Rated ${rating} stars.`,
                            )
                          }
                          type="button"
                        >
                          <Star
                            aria-hidden="true"
                            fill={
                              selectedVersion.rating &&
                              selectedVersion.rating >= rating
                                ? "currentColor"
                                : "none"
                            }
                            size={15}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    aria-pressed={selectedVersion.favorite}
                    className={styles.favoriteButton}
                    disabled={actionBusy}
                    onClick={() =>
                      void annotate(
                        { favorite: !selectedVersion.favorite },
                        selectedVersion.favorite
                          ? "Removed from favorites."
                          : "Added to favorites.",
                      )
                    }
                    type="button"
                  >
                    <Heart
                      aria-hidden="true"
                      fill={selectedVersion.favorite ? "currentColor" : "none"}
                      size={15}
                    />
                    {selectedVersion.favorite ? "Favorited" : "Favorite"}
                  </button>
                  <label className={styles.notesField}>
                    <span>Notes</span>
                    <textarea
                      onChange={(event) =>
                        setAnnotationDrafts((current) => ({
                          ...current,
                          [selectedVersion.storageId]: {
                            ...current[selectedVersion.storageId],
                            notes: event.target.value,
                          },
                        }))
                      }
                      rows={3}
                      value={selectedDraft.notes ?? selectedVersion.notes}
                    />
                  </label>
                  <button
                    className={styles.saveMetadata}
                    disabled={actionBusy}
                    onClick={() =>
                      void annotate(
                        {
                          title:
                            selectedDraft.title ?? selectedVersion.title,
                          notes: selectedDraft.notes ?? selectedVersion.notes,
                        },
                        "Version title and notes saved.",
                      )
                    }
                    type="button"
                  >
                    Save title & notes
                  </button>
                </div>

                <section className={styles.promptPanel}>
                  <div className={styles.sectionTitle}>
                    <div>
                      <h3>Clean render prompt</h3>
                      <p>Exact saved prompt for this immutable version.</p>
                    </div>
                    <span>{selectedVersion.dna.directives.length} directives</span>
                  </div>
                  <pre>{selectedVersion.cleanRenderPrompt ?? "Original input only; no clean prompt was saved for 0P."}</pre>
                </section>

                <section className={styles.diffPanel}>
                  <div className={styles.sectionTitle}>
                    <div>
                      <h3>Version diff</h3>
                      <p>Compare prompt text and structured DNA fields.</p>
                    </div>
                    <label>
                      <span>Compare against</span>
                      <select
                        onChange={(event) =>
                          {
                            setCompareStorageId(
                              (event.target.value ||
                                null) as PromptVersionId | null,
                            );
                            setDiff(null);
                          }
                        }
                        value={compareStorageId ?? ""}
                      >
                        <option value="">Choose a version</option>
                        {selectedGroup.versions
                          .filter(
                            (version) =>
                              version.storageId !== selectedVersion.storageId,
                          )
                          .map((version) => (
                            <option
                              key={version.storageId}
                              value={version.storageId}
                            >
                              {version.versionId} · {version.title}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                  {diff && compareVersion ? (
                    <>
                      <div className={styles.promptDiff}>
                        <div>
                          <span>{compareVersion.versionId} before</span>
                          <p>{diff.prompt.before ?? "No clean prompt"}</p>
                        </div>
                        <ChevronRight aria-hidden="true" size={18} />
                        <div>
                          <span>{selectedVersion.versionId} after</span>
                          <p>{diff.prompt.after ?? "No clean prompt"}</p>
                        </div>
                      </div>
                      {diff.dna.length > 0 ? (
                        <div className={styles.dnaDiffTable} role="table">
                          <div role="row">
                            <strong role="columnheader">DNA field</strong>
                            <strong role="columnheader">Before</strong>
                            <strong role="columnheader">After</strong>
                          </div>
                          {diff.dna.map((entry) => (
                            <div key={entry.path} role="row">
                              <code role="cell">{entry.path}</code>
                              <span role="cell">{formatJson(entry.before)}</span>
                              <span role="cell">{formatJson(entry.after)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className={styles.noDiff}>
                          No authored DNA fields differ.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className={styles.noDiff}>
                      Select another version to inspect its prompt and DNA
                      changes.
                    </p>
                  )}
                </section>
              </>
            ) : (
              <div className={styles.emptyDetail}>
                <GitBranch aria-hidden="true" size={24} />
                <h2>Select a version</h2>
                <p>
                  Choose 0P, a major V version, or a named branch to inspect
                  its prompt, DNA, annotations, and lineage.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      {exportText !== null ? (
        <ExportDialog
          onClose={() => setExportText(null)}
          text={exportText}
        />
      ) : null}
    </AppShell>
  );
}

function HistoryGroupView({
  group,
  view,
  selectedStorageId,
  onSelect,
}: {
  group: PromptHistoryGroup;
  view: HistoryView;
  selectedStorageId: PromptVersionId | null;
  onSelect: (
    group: PromptHistoryGroup,
    version: PromptHistoryVersion,
  ) => void;
}) {
  const versions =
    view === "timeline"
      ? [...group.versions].sort((left, right) =>
          right.createdAt.localeCompare(left.createdAt),
        )
      : group.versions;
  return (
    <section className={styles.historyGroup}>
      <header>
        <h2>{group.prompt.title}</h2>
        <span>{group.versions.length}</span>
      </header>
      <p>{group.prompt.originalText}</p>
      {view === "tree" ? (
        <ul className={styles.tree}>
          {group.tree.map((node) => (
            <TreeNode
              group={group}
              key={node.version.storageId}
              node={node}
              onSelect={onSelect}
              selectedStorageId={selectedStorageId}
            />
          ))}
        </ul>
      ) : (
        <ol
          className={
            view === "timeline" ? styles.timeline : styles.versionList
          }
        >
          {versions.map((version) => (
            <li key={version.storageId}>
              <VersionButton
                active={version.storageId === selectedStorageId}
                onClick={() => onSelect(group, version)}
                version={version}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function TreeNode({
  node,
  group,
  selectedStorageId,
  onSelect,
}: {
  node: HistoryTreeNode;
  group: PromptHistoryGroup;
  selectedStorageId: PromptVersionId | null;
  onSelect: (
    group: PromptHistoryGroup,
    version: PromptHistoryVersion,
  ) => void;
}) {
  return (
    <li>
      <VersionButton
        active={node.version.storageId === selectedStorageId}
        onClick={() => onSelect(group, node.version)}
        version={node.version}
      />
      {node.children.length > 0 ? (
        <ul>
          {node.children.map((child) => (
            <TreeNode
              group={group}
              key={child.version.storageId}
              node={child}
              onSelect={onSelect}
              selectedStorageId={selectedStorageId}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function VersionButton({
  version,
  active,
  onClick,
}: {
  version: PromptHistoryVersion;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      aria-current={active ? "true" : undefined}
      className={styles.versionButton}
      data-selected={active}
      onClick={onClick}
      type="button"
    >
      <span data-kind={versionKind(version.versionId)}>
        {version.versionId}
      </span>
      <span>
        <strong>{version.title}</strong>
        <small>
          {version.parentVersionId
            ? `from ${version.parentVersionId}`
            : "root"}
          {version.isActive ? " · active" : ""}
        </small>
      </span>
      {version.favorite ? (
        <Heart aria-label="Favorite" fill="currentColor" size={12} />
      ) : null}
    </button>
  );
}

function ViewButton({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button aria-pressed={active} onClick={onClick} type="button">
      {icon}
      {label}
    </button>
  );
}

function ExportDialog({
  text,
  onClose,
}: {
  text: string;
  onClose: () => void;
}) {
  return (
    <div className={styles.dialogBackdrop}>
      <section
        aria-label="Export prompt history"
        aria-modal="true"
        className={styles.exportDialog}
        role="dialog"
      >
        <header>
          <div>
            <h2>Export prompt history</h2>
            <p>Portable JSON includes lineage, DNA, prompts, and annotations.</p>
          </div>
          <button onClick={onClose} type="button">
            Close
          </button>
        </header>
        <textarea
          aria-label="Prompt history JSON"
          readOnly
          rows={20}
          value={text}
        />
        <button
          onClick={() => void navigator.clipboard?.writeText(text)}
          type="button"
        >
          <Copy aria-hidden="true" size={14} />
          Copy JSON
        </button>
      </section>
    </div>
  );
}

function findVersion(
  snapshot: PromptHistoryWorkspaceSnapshot,
  promptId: PromptId,
  storageId: PromptVersionId,
): PromptHistoryVersion | null {
  return (
    snapshot.groups
      .find((group) => group.prompt.promptId === promptId)
      ?.versions.find((version) => version.storageId === storageId) ?? null
  );
}

function versionKind(value: string): "original" | "major" | "branch" {
  if (value === "0P") return "original";
  return /^V\d+$/.test(value) ? "major" : "branch";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function formatJson(value: unknown): string {
  if (value === undefined) return "—";
  const encoded = JSON.stringify(value);
  return encoded && encoded.length > 180
    ? `${encoded.slice(0, 177)}…`
    : encoded;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected history error.";
}
