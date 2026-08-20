"use client";
/* Local Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { AppShell } from "@/components/layout/app-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  adaptiveColumnCount,
  compareIsReady,
  diffPromptText,
  moveViewer,
  openViewer,
  toggleCompare,
  type GenerationHistoryItem,
  type PreviewPreferences,
  type ViewerState,
} from "@studio/generation-history";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Expand,
  Heart,
  ImageIcon,
  Images,
  LoaderCircle,
  Save,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type MutableRefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  indexedDbResultsSource,
  type ResultsHistoryBatch,
  type ResultsHistoryItem,
  type ResultsSource,
} from "./results-source";

const DEFAULT_PREFERENCES: PreviewPreferences = {
  previewSize: 180,
  compareIds: [],
};

export function ResultsScreen({
  source = indexedDbResultsSource,
}: {
  source?: ResultsSource;
}) {
  const [batches, setBatches] = useState<ResultsHistoryBatch[]>([]);
  const [preferences, setPreferences] =
    useState<PreviewPreferences>(DEFAULT_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [containerWidth, setContainerWidth] = useState(1120);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const savedPreferencesRef = useRef<string | null>(null);
  const urlsRef = useRef(new Set<string>());

  const allItems = useMemo(
    () => batches.flatMap((batch) => batch.items),
    [batches],
  );
  const itemById = useMemo(
    () => new Map(allItems.map((item) => [item.id, item])),
    [allItems],
  );
  const viewerItem = viewer ? itemById.get(viewer.activeId) ?? null : null;
  const compareItems = preferences.compareIds
    .map((id) => itemById.get(id))
    .filter((item): item is ResultsHistoryItem => Boolean(item));
  const compareReady = compareIsReady(compareItems.map((item) => item.id));
  const columns = adaptiveColumnCount(
    containerWidth,
    preferences.previewSize,
    12,
  );

  useEffect(() => {
    let cancelled = false;
    const trackedUrls = urlsRef.current;
    void source
      .load()
      .then((snapshot) => {
        if (cancelled) {
          revokeBatchUrls(snapshot.batches);
          return;
        }
        replaceTrackedUrls(urlsRef, snapshot.batches);
        setBatches(snapshot.batches);
        setPreferences(snapshot.preferences);
        setNotesDraft(
          Object.fromEntries(
            snapshot.batches
              .flatMap((batch) => batch.items)
              .map((item) => [item.id, item.notes]),
          ),
        );
        savedPreferencesRef.current = JSON.stringify(
          snapshot.preferences,
        );
        setMessage(null);
      })
      .catch((error) => {
        if (!cancelled) {
          setMessage(errorMessage(error, "Results could not be loaded."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      revokeTrackedUrls(trackedUrls);
    };
  }, [source]);

  useEffect(() => {
    const node = gridRef.current;
    if (!node) return;
    const updateWidth = () =>
      setContainerWidth(node.getBoundingClientRect().width || 1120);
    updateWidth();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading]);

  useEffect(() => {
    if (loading) return;
    const serialized = JSON.stringify(preferences);
    if (savedPreferencesRef.current === serialized) return;
    const timer = window.setTimeout(() => {
      void source
        .savePreferences(preferences)
        .then((saved) => {
          savedPreferencesRef.current = JSON.stringify(saved);
        })
        .catch((error) => {
          setMessage(
            errorMessage(error, "Preview preferences could not be saved."),
          );
        });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loading, preferences, source]);

  useEffect(() => {
    if (!viewer) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setViewer(null);
        return;
      }
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        setViewer((current) =>
          current
            ? moveViewer(
                current,
                event.key === "ArrowRight" ? "next" : "previous",
              )
            : current,
        );
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [viewer]);

  const updateItem = (
    id: string,
    changes: Partial<
      Pick<GenerationHistoryItem, "favorite" | "rating" | "notes">
    >,
  ) => {
    setBatches((current) =>
      current.map((batch) => ({
        ...batch,
        items: batch.items.map((item) =>
          item.id === id ? { ...item, ...changes } : item,
        ),
      })),
    );
  };

  const annotate = async (
    item: ResultsHistoryItem,
    changes: Partial<
      Pick<GenerationHistoryItem, "favorite" | "rating" | "notes">
    >,
    successMessage: string,
  ) => {
    setActionBusy(`annotate:${item.id}`);
    try {
      const updated = await source.annotate(item.id, changes);
      updateItem(item.id, updated);
      if (changes.notes !== undefined) {
        setNotesDraft((current) => ({
          ...current,
          [item.id]: updated.notes,
        }));
      }
      setMessage(successMessage);
    } catch (error) {
      setMessage(errorMessage(error, "Result details could not be saved."));
    } finally {
      setActionBusy(null);
    }
  };

  const toggleCompareItem = (id: string) => {
    try {
      setPreferences((current) => toggleCompare(current, id));
      setMessage(null);
    } catch (error) {
      setMessage(errorMessage(error, "Choose no more than four results."));
    }
  };

  const openItem = (item: ResultsHistoryItem) => {
    setViewer(openViewer(allItems.map((candidate) => candidate.id), item.id));
  };

  const favoriteBatch = async (batch: ResultsHistoryBatch) => {
    setActionBusy(`batch:${batch.id}`);
    try {
      for (const item of batch.items) {
        if (item.favorite) continue;
        const updated = await source.annotate(item.id, { favorite: true });
        updateItem(item.id, updated);
      }
      setMessage(`Favorited ${batch.items.length} batch results.`);
    } catch (error) {
      setMessage(errorMessage(error, "The batch could not be favorited."));
    } finally {
      setActionBusy(null);
    }
  };

  const compareBatch = (batch: ResultsHistoryBatch) => {
    if (!compareIsReady(batch.itemIds)) return;
    setPreferences((current) => ({
      ...current,
      compareIds: [...batch.itemIds],
    }));
    setCompareOpen(true);
  };

  const copyBatchPrompts = async (batch: ResultsHistoryBatch) => {
    const text = batch.items
      .map(
        (item, index) =>
          `${index + 1}. ${item.title}\n${item.cleanRenderPrompt}`,
      )
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Batch prompt pack copied.");
    } catch {
      setMessage("Clipboard access is unavailable in this browser.");
    }
  };

  const saveDerived = async (
    item: ResultsHistoryItem,
    kind: "reference" | "preset",
  ) => {
    setActionBusy(`${kind}:${item.id}`);
    try {
      if (kind === "reference") {
        await source.saveAsReference(item.id, `${item.title} reference`);
      } else {
        await source.saveAsPreset(item.id, `${item.title} preset`);
      }
      setMessage(
        kind === "reference"
          ? "Saved as a reusable reference."
          : "Saved as a reusable preset.",
      );
    } catch (error) {
      setMessage(
        errorMessage(
          error,
          kind === "reference"
            ? "Reference could not be saved."
            : "Preset could not be saved.",
        ),
      );
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <AppShell activeArea="Results">
      <main className="results-workspace" aria-labelledby="results-title">
        <header className="results-header">
          <div>
            <p className="eyebrow">Local generation review</p>
            <h1 id="results-title">Results</h1>
            <p>
              Inspect every output on equal footing, compare deliberate
              selections, and save useful visual evidence for the next pass.
            </p>
          </div>
          <div className="results-header-actions">
            <label className="results-preview-slider">
              <span>
                <SlidersHorizontal aria-hidden="true" size={14} />
                Preview size
              </span>
              <input
                aria-label="Result preview size"
                max={360}
                min={96}
                onChange={(event) =>
                  setPreferences((current) => ({
                    ...current,
                    previewSize: Number(event.target.value),
                  }))
                }
                step={12}
                type="range"
                value={preferences.previewSize}
              />
              <output>{preferences.previewSize}px</output>
            </label>
            <button
              className="results-compare-button"
              disabled={!compareReady}
              onClick={() => setCompareOpen(true)}
              type="button"
            >
              <Images aria-hidden="true" size={15} />
              Compare {compareItems.length || ""}
            </button>
          </div>
        </header>

        {message ? (
          <p className="results-message" role="status">
            {message}
          </p>
        ) : null}

        {loading ? (
          <div className="results-empty" role="status">
            <LoaderCircle aria-hidden="true" className="spin" size={25} />
            <strong>Loading local results</strong>
            <span>Restoring batches, annotations, and preview settings.</span>
          </div>
        ) : batches.length === 0 ? (
          <div className="results-empty">
            <ImageIcon aria-hidden="true" size={28} />
            <strong>No approved-provider results yet</strong>
            <span>
              The Studio remains fully usable in prompt-only mode. Generated
              images from ChatGPT Images or Nano Banana Pro will appear here.
            </span>
            <a href="/studio">
              <Sparkles aria-hidden="true" size={15} />
              Open Prompt Architect
            </a>
          </div>
        ) : (
          <div className="results-batch-list">
            {batches.map((batch, batchIndex) => (
              <section
                aria-labelledby={`batch-title-${batch.id}`}
                className="results-batch"
                key={batch.id}
              >
                <header className="results-batch-header">
                  <div>
                    <span>Batch {batches.length - batchIndex}</span>
                    <h2 id={`batch-title-${batch.id}`}>
                      {batch.items.length}{" "}
                      {batch.items.length === 1 ? "result" : "results"}
                    </h2>
                    <time dateTime={batch.createdAt}>
                      {formatDate(batch.createdAt)}
                    </time>
                  </div>
                  <div aria-label="Batch actions">
                    <button
                      disabled={
                        actionBusy === `batch:${batch.id}` ||
                        batch.items.every((item) => item.favorite)
                      }
                      onClick={() => void favoriteBatch(batch)}
                      type="button"
                    >
                      <Heart aria-hidden="true" size={14} />
                      Favorite all
                    </button>
                    <button
                      disabled={!compareIsReady(batch.itemIds)}
                      onClick={() => compareBatch(batch)}
                      type="button"
                    >
                      <Images aria-hidden="true" size={14} />
                      Compare batch
                    </button>
                    <button
                      onClick={() => void copyBatchPrompts(batch)}
                      type="button"
                    >
                      <Copy aria-hidden="true" size={14} />
                      Copy prompts
                    </button>
                  </div>
                </header>
                <div
                  className="results-grid"
                  data-column-count={columns}
                  ref={batchIndex === 0 ? gridRef : undefined}
                  style={
                    {
                      "--results-column-count": columns,
                    } as CSSProperties
                  }
                >
                  {batch.items.map((item) => (
                    <ResultCard
                      busy={actionBusy === `annotate:${item.id}`}
                      compareSelected={preferences.compareIds.includes(item.id)}
                      item={item}
                      key={item.id}
                      onFavorite={() =>
                        void annotate(
                          item,
                          { favorite: !item.favorite },
                          item.favorite
                            ? "Removed from favorites."
                            : "Added to favorites.",
                        )
                      }
                      onOpen={() => openItem(item)}
                      onToggleCompare={() => toggleCompareItem(item.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <ResultViewer
        actionBusy={actionBusy}
        item={viewerItem}
        notes={viewerItem ? notesDraft[viewerItem.id] ?? "" : ""}
        onFavorite={(item) =>
          void annotate(
            item,
            { favorite: !item.favorite },
            item.favorite ? "Removed from favorites." : "Added to favorites.",
          )
        }
        onMove={(direction) =>
          setViewer((current) =>
            current ? moveViewer(current, direction) : current,
          )
        }
        onNotesChange={(id, notes) =>
          setNotesDraft((current) => ({ ...current, [id]: notes }))
        }
        onOpenChange={(open) => {
          if (!open) setViewer(null);
        }}
        onRating={(item, rating) =>
          void annotate(item, { rating }, `Rated ${rating} of 5.`)
        }
        onSaveNotes={(item) =>
          void annotate(
            item,
            { notes: notesDraft[item.id] ?? "" },
            "Result notes saved.",
          )
        }
        onSavePreset={(item) => void saveDerived(item, "preset")}
        onSaveReference={(item) => void saveDerived(item, "reference")}
        onSelectThumbnail={(id) =>
          setViewer((current) =>
            current ? { ...current, activeId: id } : current,
          )
        }
        open={Boolean(viewerItem)}
        orderedItems={
          viewer
            ? viewer.orderedIds
                .map((id) => itemById.get(id))
                .filter((item): item is ResultsHistoryItem => Boolean(item))
            : []
        }
      />

      <CompareDialog
        items={compareItems}
        onOpenChange={setCompareOpen}
        onRemove={toggleCompareItem}
        open={compareOpen && compareReady}
      />
    </AppShell>
  );
}

function ResultCard({
  busy,
  compareSelected,
  item,
  onFavorite,
  onOpen,
  onToggleCompare,
}: {
  busy: boolean;
  compareSelected: boolean;
  item: ResultsHistoryItem;
  onFavorite: () => void;
  onOpen: () => void;
  onToggleCompare: () => void;
}) {
  return (
    <article className="result-card" data-favorite={item.favorite}>
      <button
        aria-label={`Enlarge ${item.title}`}
        className="result-card-preview"
        onClick={onOpen}
        type="button"
      >
        {item.imageUrl ? (
          <img alt="" src={item.imageUrl} />
        ) : (
          <span>
            <ImageIcon aria-hidden="true" size={24} />
            Preview unavailable
          </span>
        )}
        <span className="result-card-expand" aria-hidden="true">
          <Expand size={14} />
        </span>
      </button>
      <div className="result-card-copy">
        <strong title={item.title}>{item.title}</strong>
        <span>
          {providerLabel(item.providerId)} · {presetLabel(item.presetSize)}
        </span>
        {item.width && item.height ? (
          <small>
            {item.width} × {item.height}
          </small>
        ) : null}
      </div>
      <footer>
        <button
          aria-label={`${item.favorite ? "Remove" : "Add"} ${item.title} ${item.favorite ? "from" : "to"} favorites`}
          aria-pressed={item.favorite}
          disabled={busy}
          onClick={onFavorite}
          type="button"
        >
          <Heart
            aria-hidden="true"
            fill={item.favorite ? "currentColor" : "none"}
            size={14}
          />
        </button>
        <button
          aria-label={`${compareSelected ? "Remove" : "Add"} ${item.title} ${compareSelected ? "from" : "to"} comparison`}
          aria-pressed={compareSelected}
          onClick={onToggleCompare}
          type="button"
        >
          {compareSelected ? (
            <Check aria-hidden="true" size={14} />
          ) : (
            <Images aria-hidden="true" size={14} />
          )}
          Compare
        </button>
        <span aria-label={item.rating ? `Rated ${item.rating} of 5` : "Unrated"}>
          <Star
            aria-hidden="true"
            fill={item.rating ? "currentColor" : "none"}
            size={13}
          />
          {item.rating ?? "—"}
        </span>
      </footer>
    </article>
  );
}

function ResultViewer({
  actionBusy,
  item,
  notes,
  onFavorite,
  onMove,
  onNotesChange,
  onOpenChange,
  onRating,
  onSaveNotes,
  onSavePreset,
  onSaveReference,
  onSelectThumbnail,
  open,
  orderedItems,
}: {
  actionBusy: string | null;
  item: ResultsHistoryItem | null;
  notes: string;
  onFavorite: (item: ResultsHistoryItem) => void;
  onMove: (direction: "next" | "previous") => void;
  onNotesChange: (id: string, notes: string) => void;
  onOpenChange: (open: boolean) => void;
  onRating: (item: ResultsHistoryItem, rating: 1 | 2 | 3 | 4 | 5) => void;
  onSaveNotes: (item: ResultsHistoryItem) => void;
  onSavePreset: (item: ResultsHistoryItem) => void;
  onSaveReference: (item: ResultsHistoryItem) => void;
  onSelectThumbnail: (id: string) => void;
  open: boolean;
  orderedItems: ResultsHistoryItem[];
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="result-viewer-dialog">
        {item ? (
          <>
            <header className="result-viewer-header">
              <div>
                <DialogTitle>{item.title}</DialogTitle>
                <DialogDescription>
                  {providerLabel(item.providerId)} · {item.modelId} ·{" "}
                  {presetLabel(item.presetSize)}
                </DialogDescription>
              </div>
              <button
                aria-label="Close enlarged result"
                onClick={() => onOpenChange(false)}
                type="button"
              >
                <X aria-hidden="true" size={17} />
              </button>
            </header>
            <div className="result-viewer-body">
              <section className="result-viewer-stage">
                <button
                  aria-label="Previous result"
                  className="result-viewer-previous"
                  onClick={() => onMove("previous")}
                  type="button"
                >
                  <ArrowLeft aria-hidden="true" size={18} />
                </button>
                {item.imageUrl ? (
                  <img alt={item.title} src={item.imageUrl} />
                ) : (
                  <div className="result-viewer-missing">
                    <ImageIcon aria-hidden="true" size={34} />
                    <span>Local preview is unavailable.</span>
                  </div>
                )}
                <button
                  aria-label="Next result"
                  className="result-viewer-next"
                  onClick={() => onMove("next")}
                  type="button"
                >
                  <ArrowRight aria-hidden="true" size={18} />
                </button>
              </section>
              <aside className="result-review-panel">
                <section>
                  <span className="layer-kicker">Manual review</span>
                  <div className="result-review-favorite">
                    <button
                      aria-pressed={item.favorite}
                      disabled={actionBusy === `annotate:${item.id}`}
                      onClick={() => onFavorite(item)}
                      type="button"
                    >
                      <Heart
                        aria-hidden="true"
                        fill={item.favorite ? "currentColor" : "none"}
                        size={15}
                      />
                      {item.favorite ? "Favorited" : "Favorite"}
                    </button>
                  </div>
                  <fieldset className="result-rating">
                    <legend>Rating</legend>
                    <div>
                      {([1, 2, 3, 4, 5] as const).map((rating) => (
                        <button
                          aria-label={`Rate ${rating} of 5`}
                          aria-pressed={item.rating === rating}
                          key={rating}
                          onClick={() => onRating(item, rating)}
                          type="button"
                        >
                          <Star
                            aria-hidden="true"
                            fill={
                              item.rating && item.rating >= rating
                                ? "currentColor"
                                : "none"
                            }
                            size={16}
                          />
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </section>
                <section>
                  <label className="result-notes">
                    <span>Result notes</span>
                    <textarea
                      maxLength={2000}
                      onChange={(event) =>
                        onNotesChange(item.id, event.target.value)
                      }
                      placeholder="Record what worked and what should change."
                      value={notes}
                    />
                  </label>
                  <button
                    className="result-save-notes"
                    disabled={actionBusy === `annotate:${item.id}`}
                    onClick={() => onSaveNotes(item)}
                    type="button"
                  >
                    <Save aria-hidden="true" size={14} />
                    Save notes
                  </button>
                </section>
                <section className="result-derived-actions">
                  <a
                    href={`/results/feedback?result=${encodeURIComponent(item.id)}`}
                  >
                    <Sparkles aria-hidden="true" size={14} />
                    Review Prompt DNA
                  </a>
                  <button
                    disabled={actionBusy === `reference:${item.id}`}
                    onClick={() => onSaveReference(item)}
                    type="button"
                  >
                    <ImageIcon aria-hidden="true" size={14} />
                    Save as reference
                  </button>
                  <button
                    disabled={actionBusy === `preset:${item.id}`}
                    onClick={() => onSavePreset(item)}
                    type="button"
                  >
                    <SlidersHorizontal aria-hidden="true" size={14} />
                    Save as preset
                  </button>
                </section>
                <details className="result-prompt-details">
                  <summary>Exact clean prompt</summary>
                  <p>{item.cleanRenderPrompt}</p>
                </details>
              </aside>
            </div>
            <nav
              aria-label="Result thumbnails"
              className="result-viewer-filmstrip"
            >
              {orderedItems.map((thumbnail) => (
                <button
                  aria-label={`View ${thumbnail.title}`}
                  aria-pressed={thumbnail.id === item.id}
                  key={thumbnail.id}
                  onClick={() => onSelectThumbnail(thumbnail.id)}
                  type="button"
                >
                  {thumbnail.imageUrl ? (
                    <img alt="" src={thumbnail.imageUrl} />
                  ) : (
                    <ImageIcon aria-hidden="true" size={18} />
                  )}
                  <span>{thumbnail.title}</span>
                </button>
              ))}
            </nav>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CompareDialog({
  items,
  onOpenChange,
  onRemove,
  open,
}: {
  items: ResultsHistoryItem[];
  onOpenChange: (open: boolean) => void;
  onRemove: (id: string) => void;
  open: boolean;
}) {
  const base = items[0] ?? null;
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="result-compare-dialog">
        <header className="result-compare-header">
          <div>
            <DialogTitle>Compare {items.length} results</DialogTitle>
            <DialogDescription>
              Manual side-by-side review. No output is selected or ranked
              automatically.
            </DialogDescription>
          </div>
          <button
            aria-label="Close comparison"
            onClick={() => onOpenChange(false)}
            type="button"
          >
            <X aria-hidden="true" size={17} />
          </button>
        </header>
        <div
          className="result-compare-grid"
          data-count={items.length}
        >
          {items.map((item) => (
            <article key={item.id}>
              <div>
                {item.imageUrl ? (
                  <img alt={item.title} src={item.imageUrl} />
                ) : (
                  <ImageIcon aria-hidden="true" size={26} />
                )}
              </div>
              <header>
                <strong>{item.title}</strong>
                <button
                  aria-label={`Remove ${item.title} from comparison`}
                  onClick={() => onRemove(item.id)}
                  type="button"
                >
                  <X aria-hidden="true" size={13} />
                </button>
              </header>
            </article>
          ))}
        </div>
        {base ? (
          <section
            aria-labelledby="prompt-diff-title"
            className="result-prompt-diff"
          >
            <header>
              <span className="layer-kicker">Exact prompt evidence</span>
              <h3 id="prompt-diff-title">Prompt diff</h3>
            </header>
            {items.slice(1).map((item) => (
              <PromptDiff
                after={item.cleanRenderPrompt}
                before={base.cleanRenderPrompt}
                key={item.id}
                title={`${base.title} → ${item.title}`}
              />
            ))}
          </section>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PromptDiff({
  after,
  before,
  title,
}: {
  after: string;
  before: string;
  title: string;
}) {
  const diff = diffPromptText(before, after);
  const suffix = diff.commonSuffixLength;
  const prefix = diff.commonPrefixLength;
  const beforeEnd = suffix ? before.length - suffix : before.length;
  const afterEnd = suffix ? after.length - suffix : after.length;
  return (
    <article className="prompt-diff-row">
      <strong>{title}</strong>
      {diff.changed ? (
        <div>
          <p>
            <span>Before</span>
            <code>
              {before.slice(0, prefix)}
              <del>{before.slice(prefix, beforeEnd)}</del>
              {before.slice(beforeEnd)}
            </code>
          </p>
          <p>
            <span>After</span>
            <code>
              {after.slice(0, prefix)}
              <ins>{after.slice(prefix, afterEnd)}</ins>
              {after.slice(afterEnd)}
            </code>
          </p>
        </div>
      ) : (
        <p className="prompt-diff-identical">
          The exact clean prompts are identical.
        </p>
      )}
    </article>
  );
}

function replaceTrackedUrls(
  urlsRef: MutableRefObject<Set<string>>,
  batches: ResultsHistoryBatch[],
) {
  revokeTrackedUrls(urlsRef.current);
  for (const item of batches.flatMap((batch) => batch.items)) {
    if (item.imageUrl?.startsWith("blob:")) {
      urlsRef.current.add(item.imageUrl);
    }
  }
}

function revokeTrackedUrls(urls: Set<string>) {
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
}

function revokeBatchUrls(batches: ResultsHistoryBatch[]) {
  for (const item of batches.flatMap((batch) => batch.items)) {
    if (item.imageUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(item.imageUrl);
    }
  }
}

function providerLabel(provider: GenerationHistoryItem["providerId"]) {
  return provider === "chatgpt-images"
    ? "ChatGPT Images"
    : "Nano Banana Pro";
}

function presetLabel(preset: GenerationHistoryItem["presetSize"]) {
  return {
    square: "Square 1:1",
    portrait: "Portrait 4:5",
    story: "Story 9:16",
    landscape: "Landscape 16:9",
  }[preset];
}

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
