"use client";
/* Local Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { AppShell, type AppArea } from "@/components/layout/app-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AssetKind } from "@/domain/assets/types";
import { useStudioStore } from "@/features/studio/studio-store";
import { subscribeToWorkspaceChanges } from "@/infrastructure/local/cross-tab-lock";
import {
  Archive,
  FolderKanban,
  Heart,
  ImageIcon,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createProject,
  getLocalAssetDetail,
  listLocalAssets,
  localAssetObjectUrl,
  setAssetArchived,
  setAssetProjectMembership,
  toggleFavoriteAsset,
  type LocalAssetDetail,
  type LocalAssetSummary,
} from "./local-assets";

export type WorkspaceBrowserMode = "history" | "library" | "projects";

const PAGE_SIZE = 48;

const modeConfig: Record<
  WorkspaceBrowserMode,
  {
    area: AppArea;
    eyebrow: string;
    title: string;
    description: string;
    kinds: AssetKind[];
  }
> = {
  history: {
    area: "History",
    eyebrow: "Immutable local timeline",
    title: "History",
    description:
      "Revisit prompts, generations, batches, and references without losing their original versions.",
    kinds: ["prompt", "image", "batch", "reference"],
  },
  library: {
    area: "Library",
    eyebrow: "Reusable local assets",
    title: "Library",
    description:
      "Search saved images, references, and prompts stored in this browser.",
    kinds: ["image", "reference", "prompt"],
  },
  projects: {
    area: "Projects",
    eyebrow: "Local workspaces",
    title: "Projects",
    description:
      "Create lightweight workspaces and explicitly organize assets without silent assignment.",
    kinds: ["project"],
  },
};

interface DisplayAsset extends LocalAssetSummary {
  url: string | null;
}

export function WorkspaceBrowserScreen({
  mode,
}: {
  mode: WorkspaceBrowserMode;
}) {
  const config = modeConfig[mode];
  const router = useRouter();
  const setPrompt = useStudioStore((state) => state.setPrompt);
  const setPreparedIntent = useStudioStore((state) => state.setPreparedIntent);
  const setViewMode = useStudioStore((state) => state.setViewMode);
  const [assets, setAssets] = useState<DisplayAsset[]>([]);
  const [projects, setProjects] = useState<LocalAssetSummary[]>([]);
  const [assetLimit, setAssetLimit] = useState(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [kind, setKind] = useState<AssetKind | "all">("all");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [projectDescription, setProjectDescription] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [search, setSearch] = useState("");
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LocalAssetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pendingArchive, setPendingArchive] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const urlsRef = useRef(new Set<string>());
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const refresh = useCallback(async () => {
    const [allSummaries, projectSummaries] = await Promise.all([
      listLocalAssets(config.kinds, {
        includeArchived,
        limit: assetLimit + 1,
      }),
      listLocalAssets(["project"], { limit: 200 }),
    ]);
    const summaries = allSummaries.slice(0, assetLimit);
    const next = await Promise.all(
      summaries.map(async (asset) => {
        const url = await localAssetObjectUrl(asset);
        if (url) urlsRef.current.add(url);
        return { ...asset, url };
      }),
    );
    setAssets((current) => {
      for (const asset of current) {
        if (asset.url) {
          URL.revokeObjectURL(asset.url);
          urlsRef.current.delete(asset.url);
        }
      }
      return next;
    });
    setProjects(projectSummaries);
    setHasMore(allSummaries.length > assetLimit);
    setLoading(false);
  }, [assetLimit, config.kinds, includeArchived]);

  const refreshDetail = useCallback(async (assetId: string) => {
    setDetailLoading(true);
    try {
      setDetail(await getLocalAssetDetail(assetId));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const trackedUrls = urlsRef.current;
    void refresh();
    const unsubscribe = subscribeToWorkspaceChanges(() => void refresh());
    return () => {
      unsubscribe();
      for (const url of trackedUrls) URL.revokeObjectURL(url);
      trackedUrls.clear();
    };
  }, [refresh]);

  const visibleAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assets.filter(
      (asset) =>
        (kind === "all" || asset.kind === kind) &&
        (!query ||
          asset.title.toLowerCase().includes(query) ||
          asset.detail.toLowerCase().includes(query) ||
          asset.tags.some((tag) => tag.toLowerCase().includes(query))),
    );
  }, [assets, kind, search]);

  const reusePrompt = (asset: LocalAssetSummary) => {
    setPrompt(asset.detail);
    setPreparedIntent(null);
    setViewMode("create");
    router.push("/studio");
  };

  const submitProject = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await createProject(projectTitle, projectDescription);
      setProjectTitle("");
      setProjectDescription("");
      setMessage("Project created locally.");
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Project creation failed.",
      );
    }
  };

  const openDetails = (asset: LocalAssetSummary) => {
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    setSelectedAssetId(asset.assetId);
    setPendingArchive(false);
    setSelectedProjectId("");
    setDetail(null);
    void refreshDetail(asset.assetId).catch((error) => {
      setMessage(
        error instanceof Error ? error.message : "Asset details could not load.",
      );
      setSelectedAssetId(null);
    });
  };

  const toggleFavorite = async (asset: LocalAssetSummary) => {
    try {
      await toggleFavoriteAsset(asset.assetId);
      setMessage(
        asset.tags.includes("favorite")
          ? "Removed from favorites as a new version."
          : "Added to favorites as a new version.",
      );
      await Promise.all([
        refresh(),
        selectedAssetId === asset.assetId
          ? refreshDetail(asset.assetId)
          : Promise.resolve(),
      ]);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Favorite could not be saved.",
      );
    }
  };

  const changeArchiveState = async (archived: boolean) => {
    if (!detail) return;
    setActionBusy(true);
    try {
      await setAssetArchived(detail.summary.assetId, archived);
      setMessage(
        archived
          ? "Asset archived as a reversible new version."
          : "Asset restored as a new version.",
      );
      setPendingArchive(false);
      await Promise.all([
        refresh(),
        refreshDetail(detail.summary.assetId),
      ]);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Archive state could not be changed.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const changeProjectMembership = async (
    projectAssetId: string,
    assigned: boolean,
    targetAssetId = detail?.summary.assetId,
  ) => {
    if (!detail || !projectAssetId || !targetAssetId) return;
    setActionBusy(true);
    try {
      await setAssetProjectMembership(
        targetAssetId,
        projectAssetId,
        assigned,
      );
      setMessage(
        assigned
          ? "Asset assigned to the project with immutable versions."
          : "Asset removed from the project with immutable versions.",
      );
      setSelectedProjectId("");
      await Promise.all([
        refresh(),
        refreshDetail(detail.summary.assetId),
      ]);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Project membership could not be changed.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <AppShell activeArea={config.area}>
      <main className="workspace-browser" aria-labelledby={`${mode}-title`}>
        <header className="workspace-browser-header">
          <div>
            <p className="eyebrow">{config.eyebrow}</p>
            <h1 id={`${mode}-title`}>{config.title}</h1>
            <p>{config.description}</p>
          </div>
          <a className="workspace-primary-action" href="/studio">
            <Sparkles aria-hidden="true" size={15} />
            Open Studio
          </a>
        </header>

        {mode === "projects" ? (
          <form className="project-create-panel" onSubmit={submitProject}>
            <div>
              <p className="layer-kicker">New project</p>
              <h2>Start an organized workspace</h2>
            </div>
            <label>
              <span>Name</span>
              <input
                maxLength={120}
                onChange={(event) => setProjectTitle(event.target.value)}
                placeholder="Campaign or collection name"
                required
                value={projectTitle}
              />
            </label>
            <label>
              <span>Description</span>
              <input
                maxLength={500}
                onChange={(event) => setProjectDescription(event.target.value)}
                placeholder="Optional intent"
                value={projectDescription}
              />
            </label>
            <button type="submit">
              <Plus aria-hidden="true" size={15} />
              Create project
            </button>
          </form>
        ) : null}

        <section
          className="asset-browser-panel"
          aria-label={`${config.title} assets`}
        >
          <div className="asset-browser-toolbar">
            <label className="asset-search">
              <Search aria-hidden="true" size={16} />
              <span className="sr-only">Search {config.title}</span>
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder={`Search ${config.title.toLowerCase()}`}
                type="search"
                value={search}
              />
            </label>
            <div className="asset-browser-filters">
              {config.kinds.length > 1 ? (
                <div
                  className="asset-kind-filter"
                  aria-label="Filter by asset type"
                >
                  <button
                    aria-pressed={kind === "all"}
                    onClick={() => setKind("all")}
                    type="button"
                  >
                    All
                  </button>
                  {config.kinds.map((itemKind) => (
                    <button
                      aria-pressed={kind === itemKind}
                      key={itemKind}
                      onClick={() => setKind(itemKind)}
                      type="button"
                    >
                      {itemKind}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                aria-pressed={includeArchived}
                className="archived-filter"
                onClick={() => {
                  setLoading(true);
                  setAssetLimit(PAGE_SIZE);
                  setIncludeArchived((current) => !current);
                }}
                type="button"
              >
                <Archive aria-hidden="true" size={14} />
                {includeArchived ? "Archived shown" : "Show archived"}
              </button>
            </div>
          </div>

          {message ? (
            <p className="workspace-message" role="status">
              {message}
            </p>
          ) : null}

          {loading ? (
            <div className="workspace-loading" role="status">
              <LoaderCircle aria-hidden="true" className="spin" size={20} />
              Loading local workspace…
            </div>
          ) : visibleAssets.length > 0 ? (
            <>
              <div className="asset-card-grid">
                {visibleAssets.map((asset) => (
                  <article
                    className="asset-card"
                    data-archived={Boolean(asset.archivedAt)}
                    key={asset.assetId}
                  >
                    <div className="asset-card-preview">
                      {asset.url ? (
                        <img alt="" src={asset.url} />
                      ) : asset.kind === "project" ? (
                        <FolderKanban aria-hidden="true" size={28} />
                      ) : (
                        <ImageIcon aria-hidden="true" size={28} />
                      )}
                      <span>
                        {asset.kind}
                        {asset.archivedAt ? " · archived" : ""}
                      </span>
                    </div>
                    <div className="asset-card-copy">
                      <div>
                        <h2>{asset.title}</h2>
                        <p>{asset.detail}</p>
                      </div>
                      <time dateTime={asset.updatedAt}>
                        {formatLocalDate(asset.updatedAt)}
                      </time>
                    </div>
                    <div className="asset-card-actions">
                      {asset.kind === "prompt" ? (
                        <button onClick={() => reusePrompt(asset)} type="button">
                          Reuse in Studio
                        </button>
                      ) : null}
                      <button onClick={() => openDetails(asset)} type="button">
                        Details
                      </button>
                      <button
                        aria-label={`${asset.tags.includes("favorite") ? "Remove" : "Add"} ${asset.title} ${asset.tags.includes("favorite") ? "from" : "to"} favorites`}
                        aria-pressed={asset.tags.includes("favorite")}
                        onClick={() => void toggleFavorite(asset)}
                        type="button"
                      >
                        <Heart aria-hidden="true" size={14} />
                        <span className="sr-only">
                          {asset.tags.includes("favorite")
                            ? "Favorited"
                            : "Favorite"}
                        </span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {hasMore ? (
                <div className="asset-load-more">
                  <button
                    onClick={() =>
                      setAssetLimit((current) => current + PAGE_SIZE)
                    }
                    type="button"
                  >
                    Load more
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="workspace-empty">
              {mode === "projects" ? (
                <FolderKanban aria-hidden="true" size={25} />
              ) : (
                <ImageIcon aria-hidden="true" size={25} />
              )}
              <h2>
                {search
                  ? "Nothing matches that search"
                  : `No ${config.title.toLowerCase()} yet`}
              </h2>
              <p>
                {mode === "projects"
                  ? "Create the first project above."
                  : "Generate or import an asset in Studio and it will appear here automatically."}
              </p>
            </div>
          )}
        </section>
      </main>

      <Dialog
        open={selectedAssetId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedAssetId(null);
            setDetail(null);
            setPendingArchive(false);
          }
        }}
      >
        <DialogContent
          className="asset-detail-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            lastFocusedRef.current?.focus();
          }}
        >
          {detailLoading || !detail ? (
            <>
              <DialogTitle className="sr-only">Loading asset details</DialogTitle>
              <DialogDescription className="sr-only">
                Loading the current version and immutable history.
              </DialogDescription>
              <div className="asset-detail-loading" role="status">
                <LoaderCircle aria-hidden="true" className="spin" size={20} />
                Loading asset details…
              </div>
            </>
          ) : (
            <>
              <header className="asset-detail-header">
                <div>
                  <p className="layer-kicker">{detail.summary.kind} asset</p>
                  <DialogTitle>{detail.summary.title}</DialogTitle>
                  <DialogDescription>
                    {detail.summary.detail}
                  </DialogDescription>
                </div>
                <button
                  aria-label="Close asset details"
                  className="asset-detail-close"
                  onClick={() => setSelectedAssetId(null)}
                  type="button"
                >
                  Close
                </button>
              </header>

              <div className="asset-detail-actions">
                {detail.summary.kind === "prompt" ? (
                  <button onClick={() => reusePrompt(detail.summary)} type="button">
                    Reuse in Studio
                  </button>
                ) : null}
                <button
                  aria-pressed={detail.summary.tags.includes("favorite")}
                  disabled={actionBusy}
                  onClick={() => void toggleFavorite(detail.summary)}
                  type="button"
                >
                  <Heart aria-hidden="true" size={14} />
                  {detail.summary.tags.includes("favorite")
                    ? "Favorited"
                    : "Favorite"}
                </button>
                {detail.summary.archivedAt ? (
                  <button
                    disabled={actionBusy}
                    onClick={() => void changeArchiveState(false)}
                    type="button"
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                    Restore
                  </button>
                ) : (
                  <button
                    disabled={actionBusy}
                    onClick={() => setPendingArchive(true)}
                    type="button"
                  >
                    <Archive aria-hidden="true" size={14} />
                    Archive
                  </button>
                )}
              </div>

              {pendingArchive ? (
                <div className="asset-archive-confirm" role="alert">
                  <div>
                    <strong>Archive this asset?</strong>
                    <p>
                      It will be hidden from normal views. Restore creates
                      another immutable version.
                    </p>
                  </div>
                  <button
                    disabled={actionBusy}
                    onClick={() => setPendingArchive(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="danger-action"
                    disabled={actionBusy}
                    onClick={() => void changeArchiveState(true)}
                    type="button"
                  >
                    Confirm archive
                  </button>
                </div>
              ) : null}

              <div className="asset-detail-scroll">
                <section className="asset-detail-section">
                  <h2>Overview</h2>
                  <dl className="asset-metadata-grid">
                    <div>
                      <dt>Type</dt>
                      <dd>{detail.summary.kind}</dd>
                    </div>
                    <div>
                      <dt>Revision</dt>
                      <dd>{detail.summary.revision}</dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd>
                        {detail.summary.archivedAt ? "Archived" : "Active"}
                      </dd>
                    </div>
                    <div>
                      <dt>Updated</dt>
                      <dd>{formatLocalDate(detail.summary.updatedAt)}</dd>
                    </div>
                  </dl>
                </section>

                <section className="asset-detail-section">
                  <div className="asset-detail-section-heading">
                    <h2>Projects & relationships</h2>
                    <span>{detail.relationships.length} recorded links</span>
                  </div>
                  {detail.summary.kind !== "project" ? (
                    <>
                      <div className="asset-project-assignment">
                        <label>
                          <span>Add to project</span>
                          <select
                            disabled={actionBusy}
                            onChange={(event) =>
                              setSelectedProjectId(event.target.value)
                            }
                            value={selectedProjectId}
                          >
                            <option value="">Choose a project</option>
                            {projects
                              .filter(
                                (project) =>
                                  !detail.summary.projectIds.includes(
                                    project.assetId,
                                  ),
                              )
                              .map((project) => (
                                <option
                                  key={project.assetId}
                                  value={project.assetId}
                                >
                                  {project.title}
                                </option>
                              ))}
                          </select>
                        </label>
                        <button
                          disabled={!selectedProjectId || actionBusy}
                          onClick={() =>
                            void changeProjectMembership(
                              selectedProjectId,
                              true,
                            )
                          }
                          type="button"
                        >
                          Assign
                        </button>
                      </div>
                      {detail.projects.length > 0 ? (
                        <ul className="asset-project-list">
                          {detail.projects.map((project) => (
                            <li key={project.assetId}>
                              <span>{project.title}</span>
                              <button
                                disabled={actionBusy}
                                onClick={() =>
                                  void changeProjectMembership(
                                    project.assetId,
                                    false,
                                  )
                                }
                                type="button"
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="asset-detail-empty">
                          Not assigned to a project.
                        </p>
                      )}
                    </>
                  ) : detail.members.length > 0 ? (
                    <ul className="asset-project-list">
                      {detail.members.map((member) => (
                        <li key={member.assetId}>
                          <span>
                            {member.title} <small>{member.kind}</small>
                          </span>
                          <button
                            disabled={actionBusy}
                            onClick={() =>
                              void changeProjectMembership(
                                detail.summary.assetId,
                                false,
                                member.assetId,
                              )
                            }
                            type="button"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="asset-detail-empty">
                      No assets assigned yet. Open an asset’s details in History
                      or Library to assign it here.
                    </p>
                  )}
                  {detail.relationships.length > 0 ? (
                    <ul className="asset-relationship-list">
                      {detail.relationships.map((relationship) => (
                        <li key={relationship.id}>
                          <span>{relationship.relation}</span>
                          <strong>{relationship.relatedTitle}</strong>
                          <small>{relationship.direction}</small>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>

                <section className="asset-detail-section">
                  <div className="asset-detail-section-heading">
                    <h2>Versions</h2>
                    <span>{detail.versions.length} immutable revisions</span>
                  </div>
                  <ol className="asset-version-list">
                    {detail.versions.map((version) => (
                      <li key={version.id}>
                        <span>v{version.revision}</span>
                        <div>
                          <strong>{version.changeReason}</strong>
                          <time dateTime={version.createdAt}>
                            {formatLocalDate(version.createdAt)}
                          </time>
                        </div>
                        {version.isCurrent ? <small>Current</small> : null}
                      </li>
                    ))}
                  </ol>
                </section>

                <section className="asset-detail-section">
                  <div className="asset-detail-section-heading">
                    <h2>Activity</h2>
                    <span>{detail.events.length} events</span>
                  </div>
                  <ul className="asset-event-list">
                    {detail.events.map((event) => (
                      <li key={event.id}>
                        <strong>{humanizeEvent(event.type)}</strong>
                        <time dateTime={event.occurredAt}>
                          {formatLocalDate(event.occurredAt)}
                        </time>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function formatLocalDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function humanizeEvent(value: string): string {
  return value
    .split(".")
    .at(-1)!
    .replace(/-/g, " ")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}
