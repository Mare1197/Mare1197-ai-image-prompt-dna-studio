"use client";
/* Generated local Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { AppShell } from "@/components/layout/app-shell";
import {
  Copy,
  Download,
  Expand,
  Focus,
  HardDrive,
  Heart,
  ImageIcon,
  ImagePlus,
  Layers3,
  LoaderCircle,
  Maximize2,
  Plus,
  Rows3,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  composeProviderBoundText,
  PromptDock,
} from "./components/prompt-dock";
import { StudioContextPanel } from "./components/studio-context-panel";
import { GenerationConfirmationDialog } from "./components/generation-confirmation-dialog";
import { ReferenceDropZone } from "./components/reference-drop-zone";
import { StorageRecoveryDialog } from "./components/storage-recovery-dialog";
import {
  imageObjectUrl,
  listRecentLocalImages,
  loadStudioDraft,
  persistGenerationResult,
  saveStudioDraft,
  type ProviderGenerationResponse,
  type RecentLocalImage,
} from "./studio-persistence";
import {
  createReferenceFromImage,
  loadLocalAssetBinary,
  preservePromptDraft,
  toggleFavoriteAsset,
} from "@/features/assets/local-assets";
import { validateImageBytes } from "@/infrastructure/providers/errors";
import { subscribeToWorkspaceChanges } from "@/infrastructure/local/cross-tab-lock";
import {
  importReferenceFiles,
  mergeSelectedReferences,
} from "./reference-import";
import { useStudioStore } from "./studio-store";

interface DisplayImage extends RecentLocalImage {
  url: string;
}

type GenerationUiState = "idle" | "generating" | "saving" | "failed";

interface ApprovedProviderGenerationResponse {
  runId: string;
  providerId: "chatgpt-images" | "nano-banana-pro";
  modelId: string;
  promptSha256: string;
  providerRequestSha256: string;
  outputs: Array<{
    mimeType: string;
    bytesBase64: string;
    providerSha256: string | null;
  }>;
}

export function StudioScreen() {
  const context = useStudioStore((state) => state.context);
  const focusMode = useStudioStore((state) => state.focusMode);
  const openLayer = useStudioStore((state) => state.openLayer);
  const preferredEndpointId = useStudioStore(
    (state) => state.preferredEndpointId,
  );
  const preparedIntent = useStudioStore((state) => state.preparedIntent);
  const preset = useStudioStore((state) => state.preset);
  const prompt = useStudioStore((state) => state.prompt);
  const references = useStudioStore((state) => state.references);
  const selectedEndpoint = useStudioStore((state) => state.selectedEndpoint);
  const viewMode = useStudioStore((state) => state.viewMode);
  const setContext = useStudioStore((state) => state.setContext);
  const setFocusMode = useStudioStore((state) => state.setFocusMode);
  const setOpenLayer = useStudioStore((state) => state.setOpenLayer);
  const setPreferredEndpointId = useStudioStore(
    (state) => state.setPreferredEndpointId,
  );
  const setPreparedIntent = useStudioStore((state) => state.setPreparedIntent);
  const setPreset = useStudioStore((state) => state.setPreset);
  const setPrompt = useStudioStore((state) => state.setPrompt);
  const setReferences = useStudioStore((state) => state.setReferences);
  const setSelectedEndpoint = useStudioStore(
    (state) => state.setSelectedEndpoint,
  );
  const setViewMode = useStudioStore((state) => state.setViewMode);

  const [activeIndex, setActiveIndex] = useState(0);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generationState, setGenerationState] =
    useState<GenerationUiState>("idle");
  const [hydrated, setHydrated] = useState(false);
  const [images, setImages] = useState<DisplayImage[]>([]);
  const [storageOpen, setStorageOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef(new Set<string>());

  const loadRecent = useCallback(async () => {
    const recent = await listRecentLocalImages();
    const withUrls = (
      await Promise.all(
        recent.map(async (image) => {
          const url = await imageObjectUrl(image);
          if (!url) return null;
          urlsRef.current.add(url);
          return { ...image, url };
        }),
      )
    ).filter((image): image is DisplayImage => image !== null);
    setImages((current) => {
      for (const image of current) {
        URL.revokeObjectURL(image.url);
        urlsRef.current.delete(image.url);
      }
      return withUrls;
    });
    setActiveIndex((current) =>
      withUrls.length === 0 ? 0 : Math.min(current, withUrls.length - 1),
    );
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "test") {
      return;
    }
    let active = true;
    const trackedUrls = urlsRef.current;
    void Promise.all([loadStudioDraft(), listRecentLocalImages()]).then(
      async ([draft]) => {
        if (!active) return;
        if (draft) {
          setPrompt(draft.prompt);
          setContext(draft.context);
          setPreset(draft.preset);
          setPreferredEndpointId(draft.selectedEndpointId);
          setReferences(draft.references);
        }
        await loadRecent();
        if (active) setHydrated(true);
      },
    );
    const unsubscribe = subscribeToWorkspaceChanges(() => void loadRecent());
    return () => {
      active = false;
      unsubscribe();
      for (const url of trackedUrls) URL.revokeObjectURL(url);
      trackedUrls.clear();
    };
  }, [
    loadRecent,
    setContext,
    setPreferredEndpointId,
    setPreset,
    setPrompt,
    setReferences,
  ]);

  useEffect(() => {
    if (!hydrated) return;
    const timeout = window.setTimeout(() => {
      void saveStudioDraft({
        prompt,
        context,
        preset,
        selectedEndpointId: selectedEndpoint?.id ?? preferredEndpointId,
        references: [...references],
      });
    }, 450);
    return () => window.clearTimeout(timeout);
  }, [
    context,
    hydrated,
    preferredEndpointId,
    preset,
    prompt,
    references,
    selectedEndpoint,
  ]);

  const cancelGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setGenerationError(null);
    setGenerationState("idle");
    setPreparedIntent(null);
  };

  const runGeneration = async () => {
    if (!preparedIntent) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setGenerationError(null);
    setGenerationState("generating");

    try {
      if (!navigator.onLine) {
        throw new Error(
          "You are offline. Your prompt and references remain saved locally; reconnect and retry.",
        );
      }
      const referencePayloads = await Promise.all(
        preparedIntent.references.map(async (reference) => {
          const binary = await loadLocalAssetBinary(reference.versionId);
          return {
            id: binary.id,
            mimeType: binary.mimeType,
            bytesBase64: bytesToBase64(binary.bytes),
          };
        }),
      );
      const response = await fetch("/api/generations", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          providerId: preparedIntent.endpoint.providerId,
          activeComposition: preparedIntent.activeComposition,
          reviewedPrompt: preparedIntent.finalPrompt.providerBoundText,
          promptSha256: preparedIntent.finalPrompt.sha256,
          presetSize: preparedIntent.preset,
          outputCount: 1,
          references: referencePayloads,
          confirmed: true,
        }),
        signal: controller.signal,
      });
      const result = (await response.json()) as
        | ApprovedProviderGenerationResponse
        | { error?: string };
      if (!response.ok || !("outputs" in result)) {
        throw new Error(
          "error" in result && result.error
            ? result.error
            : "Hosted generation failed",
        );
      }

      setGenerationState("saving");
      const safeResponse: ProviderGenerationResponse = {
        runId: result.runId,
        providerRequestSha256: result.providerRequestSha256,
        outputs: result.outputs.map((output) => {
          const bytes = base64ToBytes(output.bytesBase64);
          const dimensions = validateImageBytes(bytes, output.mimeType);
          return {
            ...output,
            ...dimensions,
          };
        }),
      };
      await persistGenerationResult({
        activeComposition: preparedIntent.activeComposition,
        activeDna: preparedIntent.activeDna,
        sourcePrompt: preparedIntent.finalPrompt.sourceText,
        finalPrompt: preparedIntent.finalPrompt,
        preset: preparedIntent.preset,
        endpoint: preparedIntent.endpoint,
        references: preparedIntent.references,
        response: safeResponse,
      });
      await loadRecent();
      setActiveIndex(0);
      setViewMode("review");
      setPreparedIntent(null);
      setGenerationState("idle");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setPreparedIntent(null);
        setGenerationState("idle");
        return;
      }
      setGenerationError(
        error instanceof Error ? error.message : "Hosted generation failed",
      );
      setGenerationState("failed");
    } finally {
      abortRef.current = null;
    }
  };

  const newSession = async () => {
    try {
      await preservePromptDraft({
        prompt,
        exactPrompt: composeProviderBoundText(
          prompt,
          context,
          preset,
          references,
        ),
        context,
        preset,
        references: references.map((reference) => ({
          versionId: reference.versionId,
          role: reference.role,
        })),
      });
    } catch (error) {
      setActionMessage(
        error instanceof Error
          ? `New session was not started: ${error.message}`
          : "New session was not started because the draft could not be preserved.",
      );
      return;
    }
    setPrompt("");
    setContext({ projectIntent: "", visualDirection: "" });
    setReferences([]);
    setPreparedIntent(null);
    setCompareSelection([]);
    setViewMode("create");
    setActionMessage(
      prompt.trim()
        ? "Previous prompt preserved in History."
        : "New Studio session ready.",
    );
  };

  const saveCurrentPrompt = async () => {
    if (!prompt.trim()) return;
    try {
      await preservePromptDraft({
        prompt,
        exactPrompt: composeProviderBoundText(
          prompt,
          context,
          preset,
          references,
        ),
        context,
        preset,
        references: references.map((reference) => ({
          versionId: reference.versionId,
          role: reference.role,
        })),
      });
      setActionMessage("Prompt saved to immutable local History.");
    } catch (error) {
      setActionMessage(
        error instanceof Error
          ? `Prompt could not be saved: ${error.message}`
          : "Prompt could not be saved.",
      );
    }
  };

  const activeImage = images[activeIndex] ?? null;
  const compareImages = images.filter((image) =>
    compareSelection.includes(image.assetId),
  );

  const downloadActiveImage = () => {
    if (!activeImage) return;
    const link = document.createElement("a");
    link.href = activeImage.url;
    link.download = `${activeImage.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.${activeImage.mimeType === "image/jpeg" ? "jpg" : activeImage.mimeType.split("/")[1] || "png"}`;
    link.click();
    setActionMessage("Image download started.");
  };

  const copyActivePrompt = async () => {
    if (!activeImage) return;
    try {
      await navigator.clipboard.writeText(activeImage.exactPrompt);
      setActionMessage("Exact prompt copied.");
    } catch {
      setActionMessage("Clipboard access was unavailable. The prompt remains saved.");
    }
  };

  const cloneActivePrompt = () => {
    if (!activeImage) return;
    setPrompt(activeImage.exactPrompt);
    setPreparedIntent(null);
    setViewMode("create");
    setActionMessage("Exact prompt cloned into a new editable draft.");
  };

  const favoriteActiveImage = async () => {
    if (!activeImage) return;
    try {
      await toggleFavoriteAsset(activeImage.assetId);
      await loadRecent();
      setActionMessage("Favorite status saved as a new asset version.");
    } catch (error) {
      setActionMessage(
        error instanceof Error ? error.message : "Favorite could not be saved.",
      );
    }
  };

  const attachActiveImageAsReference = async () => {
    if (!activeImage) return;
    try {
      const reference = await createReferenceFromImage(activeImage.assetId);
      setReferences([
        ...references,
        {
          assetId: reference.assetId,
          versionId: reference.versionId,
          title: reference.title,
          role: "generalInspiration",
        },
      ]);
      setViewMode("create");
      setActionMessage("Result saved and attached as a reusable reference.");
    } catch (error) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "The result could not be turned into a reference.",
      );
    }
  };

  const importDroppedReferences = useCallback(
    async (files: readonly File[]) => {
      setActionMessage(
        `Importing ${files.length} dropped image${files.length === 1 ? "" : "s"}…`,
      );
      const imported = await importReferenceFiles(files);
      if (imported.references.length > 0) {
        const currentReferences = useStudioStore.getState().references;
        setReferences(
          mergeSelectedReferences(currentReferences, imported.references),
        );
      }
      const successMessage =
        imported.references.length > 0
          ? `${imported.references.length} dropped reference${imported.references.length === 1 ? "" : "s"} saved locally and attached to this prompt.`
          : null;
      const errorMessage =
        imported.errors.length > 0
          ? `${imported.errors.length} file${imported.errors.length === 1 ? "" : "s"} skipped: ${imported.errors[0]}`
          : null;
      setActionMessage(
        [successMessage, errorMessage].filter(Boolean).join(" ") ||
          "No reference images were imported.",
      );
    },
    [setReferences],
  );

  return (
    <AppShell
      activeArea="Prompt Architect"
      contextPanel={
        <StudioContextPanel
          context={context}
          prompt={prompt}
          references={references}
          onOpenContext={() => setOpenLayer("context")}
          onOpenReferences={() => setOpenLayer("add-images")}
        />
      }
      contextPanelLabel="Prompt Architect"
      focusMode={focusMode}
      onOpenStorage={() => setStorageOpen(true)}
    >
      <main className="studio" aria-label="Studio">
        <header className="studio-header">
          <div className="studio-title">
            <span className="workspace-pulse" aria-hidden="true" />
            <div>
              <p className="eyebrow">Local workspace · autosaved</p>
              <h1>Image Studio</h1>
            </div>
          </div>

          <div className="studio-modes" aria-label="Studio view">
            {(
              [
                ["create", Sparkles, "Create"],
                ["review", Rows3, "Review"],
                ["compare", Layers3, "Compare"],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                aria-pressed={viewMode === mode}
                className="mode-button"
                key={mode}
                onClick={() => setViewMode(mode)}
                type="button"
              >
                <Icon aria-hidden="true" size={15} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="studio-actions">
            <button
              aria-label="Storage"
              className="header-action"
              onClick={() => setStorageOpen(true)}
              type="button"
            >
              <HardDrive aria-hidden="true" size={16} />
              <span>Storage</span>
            </button>
            <button
              aria-label={focusMode ? "Exit focus" : "Focus"}
              aria-pressed={focusMode}
              className="header-action"
              onClick={() => setFocusMode(!focusMode)}
              type="button"
            >
              {focusMode ? (
                <Expand aria-hidden="true" size={16} />
              ) : (
                <Focus aria-hidden="true" size={16} />
              )}
              <span>{focusMode ? "Exit focus" : "Focus"}</span>
            </button>
            <button
              aria-label="New session"
              className="new-session-button"
              onClick={() => void newSession()}
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
              <span>New session</span>
            </button>
          </div>
        </header>

        <section
          className={`generation-stage stage-${viewMode}`}
          aria-labelledby="generation-stage-title"
        >
          <div className="stage-toolbar">
            <div>
              <span className="live-dot" aria-hidden="true" />
              <span>{activeImage ? "Local result" : "Ready"}</span>
            </div>
            {activeImage ? (
              <span>
                {activeImage.width} × {activeImage.height} recorded
              </span>
            ) : (
              <span>One explicit request at a time</span>
            )}
          </div>

          {generationState === "generating" ||
          generationState === "saving" ? (
            <div className="stage-progress" role="status">
              <LoaderCircle aria-hidden="true" className="spin" size={25} />
              <strong>
                {generationState === "saving"
                  ? "Securing result locally"
                  : "Generating with hosted model"}
              </strong>
              <p>
                {generationState === "saving"
                  ? "Hashing image bytes and writing lineage."
                  : "The reviewed prompt is in flight. You can cancel from the review dialog."}
              </p>
            </div>
          ) : null}

          {generationState !== "generating" &&
          generationState !== "saving" &&
          viewMode === "compare" ? (
            compareImages.length >= 2 ? (
              <div className="compare-grid" aria-label="Manual image comparison">
                {compareImages.map((image) => (
                  <figure key={image.assetId}>
                    {/* Generated images are content-addressed local Blob URLs. */}
                    <img src={image.url} alt={image.title} />
                    <figcaption>{image.title}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <StageEmpty
                icon={<Layers3 size={23} />}
                title={
                  images.length >= 2
                    ? "Choose two or more images below"
                    : "Generate at least two images to compare"
                }
                description="Select any two to four thumbnails below. Compare mode stays manual; the Studio never picks a winner."
              />
            )
          ) : null}

          {generationState !== "generating" &&
          generationState !== "saving" &&
          viewMode !== "compare" ? (
            activeImage ? (
              <div className="result-canvas">
                <img src={activeImage.url} alt={activeImage.title} />
                <div className="result-caption">
                  <div>
                    <p className="eyebrow">Exact prompt preserved</p>
                    <h2 id="generation-stage-title">{activeImage.title}</h2>
                  </div>
                  <button
                    aria-label="Open image in a new tab"
                    className="icon-button"
                    onClick={() => window.open(activeImage.url, "_blank", "noopener")}
                    type="button"
                  >
                    <Maximize2 aria-hidden="true" size={16} />
                  </button>
                </div>
                <div
                  className="result-action-bar"
                  aria-label="Result actions"
                >
                  <button onClick={downloadActiveImage} type="button">
                    <Download aria-hidden="true" size={14} />
                    Download
                  </button>
                  <button onClick={() => void copyActivePrompt()} type="button">
                    <Copy aria-hidden="true" size={14} />
                    Copy prompt
                  </button>
                  <button onClick={cloneActivePrompt} type="button">
                    <Sparkles aria-hidden="true" size={14} />
                    Clone
                  </button>
                  <button
                    onClick={() => void attachActiveImageAsReference()}
                    type="button"
                  >
                    <ImagePlus aria-hidden="true" size={14} />
                    Use as reference
                  </button>
                  <button
                    onClick={() => void favoriteActiveImage()}
                    type="button"
                  >
                    <Heart aria-hidden="true" size={14} />
                    Favorite
                  </button>
                </div>
              </div>
            ) : (
              <StageEmpty
                icon={<ImageIcon size={23} />}
                title="A calm place to build your next image"
                description="Choose a hosted model, review the exact prompt, then generate. Every result is copied into local browser storage with its lineage."
              />
            )
          ) : null}

          {images.length > 0 ? (
            <div className="result-filmstrip" aria-label="Recent local images">
              <div className="filmstrip-label">
                <span>Recent</span>
                <small>{images.length} saved locally</small>
              </div>
              <div className="filmstrip-scroll">
                {images.map((image, index) => (
                  <button
                    aria-label={
                      viewMode === "compare"
                        ? `${compareSelection.includes(image.assetId) ? "Remove" : "Add"} ${image.title} ${compareSelection.includes(image.assetId) ? "from" : "to"} comparison`
                        : `Open ${image.title}`
                    }
                    aria-pressed={
                      viewMode === "compare"
                        ? compareSelection.includes(image.assetId)
                        : activeIndex === index
                    }
                    className="filmstrip-item"
                    key={image.assetId}
                    onClick={() => {
                      if (viewMode === "compare") {
                        setCompareSelection((current) =>
                          current.includes(image.assetId)
                            ? current.filter((id) => id !== image.assetId)
                            : current.length < 4
                              ? [...current, image.assetId]
                              : current,
                        );
                      } else {
                        setActiveIndex(index);
                      }
                    }}
                    type="button"
                  >
                    <img alt="" src={image.url} />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <PromptDock
          context={context}
          openLayer={openLayer}
          preferredEndpointId={preferredEndpointId}
          preset={preset}
          prompt={prompt}
          references={references}
          selectedEndpoint={selectedEndpoint}
          onContextChange={setContext}
          onOpenLayerChange={setOpenLayer}
          onPreparedIntent={setPreparedIntent}
          onPresetChange={setPreset}
          onPromptChange={setPrompt}
          onReferencesChange={setReferences}
          onSavePrompt={saveCurrentPrompt}
          onSelectedEndpointChange={setSelectedEndpoint}
          onStatus={setActionMessage}
        />

        {preparedIntent && generationState === "idle" ? (
          <p className="intent-status" role="status">
            Exact prompt prepared. Review the quota before generation.
          </p>
        ) : null}
        {actionMessage ? (
          <p className="action-status" role="status">
            {actionMessage}
          </p>
        ) : null}
      </main>

      <GenerationConfirmationDialog
        error={generationError}
        intent={preparedIntent}
        state={generationState}
        onCancel={cancelGeneration}
        onConfirm={() => void runGeneration()}
      />
      <StorageRecoveryDialog
        open={storageOpen}
        onOpenChange={setStorageOpen}
      />
      <ReferenceDropZone onFilesDropped={importDroppedReferences} />
    </AppShell>
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function StageEmpty({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="stage-empty-state">
      <span className="empty-mark" aria-hidden="true">{icon}</span>
      <p className="eyebrow">Generation stage</p>
      <h2 id="generation-stage-title">{title}</h2>
      <p>{description}</p>
      <div className="stage-steps" aria-label="Generation workflow">
        <span><b>1</b> Compose</span>
        <span><b>2</b> Review</span>
        <span><b>3</b> Generate</span>
        <span><b>4</b> Save locally</span>
      </div>
    </div>
  );
}
