"use client";
/* Generated local Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { AppShell } from "@/components/layout/app-shell";
import {
  Expand,
  Focus,
  HardDrive,
  ImageIcon,
  Layers3,
  LoaderCircle,
  Maximize2,
  Plus,
  Rows3,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PromptDock } from "./components/prompt-dock";
import { GenerationConfirmationDialog } from "./components/generation-confirmation-dialog";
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
import { subscribeToWorkspaceChanges } from "@/infrastructure/local/cross-tab-lock";
import { useStudioStore } from "./studio-store";

interface DisplayImage extends RecentLocalImage {
  url: string;
}

type GenerationUiState = "idle" | "generating" | "saving" | "failed";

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
  const referenceFiles = useStudioStore((state) => state.referenceFiles);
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
  const setReferenceFiles = useStudioStore(
    (state) => state.setReferenceFiles,
  );
  const setSelectedEndpoint = useStudioStore(
    (state) => state.setSelectedEndpoint,
  );
  const setViewMode = useStudioStore((state) => state.setViewMode);

  const [activeIndex, setActiveIndex] = useState(0);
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
  ]);

  useEffect(() => {
    if (!hydrated) return;
    const timeout = window.setTimeout(() => {
      void saveStudioDraft({
        prompt,
        context,
        preset,
        selectedEndpointId: selectedEndpoint?.id ?? preferredEndpointId,
      });
    }, 450);
    return () => window.clearTimeout(timeout);
  }, [
    context,
    hydrated,
    preferredEndpointId,
    preset,
    prompt,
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
      const response = await fetch("/api/generations", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          endpointId: preparedIntent.endpoint.id,
          sourcePrompt: preparedIntent.finalPrompt.sourceText,
          providerBoundPrompt: preparedIntent.finalPrompt.providerBoundText,
          promptSha256: preparedIntent.finalPrompt.sha256,
          preset: preparedIntent.preset,
          confirmed: true,
        }),
        signal: controller.signal,
      });
      const result = (await response.json()) as
        | ProviderGenerationResponse
        | { error?: string };
      if (!response.ok || !("outputs" in result)) {
        throw new Error(
          "error" in result && result.error
            ? result.error
            : "Hosted generation failed",
        );
      }

      setGenerationState("saving");
      await persistGenerationResult({
        sourcePrompt: preparedIntent.finalPrompt.sourceText,
        finalPrompt: preparedIntent.finalPrompt,
        preset: preparedIntent.preset,
        endpoint: preparedIntent.endpoint,
        response: result,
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

  const newSession = () => {
    setPrompt("");
    setContext({ projectIntent: "", visualDirection: "" });
    setReferenceFiles([]);
    setPreparedIntent(null);
    setViewMode("create");
  };

  const activeImage = images[activeIndex] ?? null;
  const compareImages = images.slice(0, Math.min(4, images.length));

  return (
    <AppShell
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
              onClick={newSession}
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
                title="Generate at least two images to compare"
                description="Compare mode stays manual. The Studio never picks a winner for you."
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
                    aria-label={`Open ${image.title}`}
                    aria-pressed={activeIndex === index}
                    className="filmstrip-item"
                    key={image.assetId}
                    onClick={() => {
                      setActiveIndex(index);
                      if (viewMode === "compare") setViewMode("review");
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
          referenceFiles={referenceFiles}
          selectedEndpoint={selectedEndpoint}
          onContextChange={setContext}
          onOpenLayerChange={setOpenLayer}
          onPreparedIntent={setPreparedIntent}
          onPresetChange={setPreset}
          onPromptChange={setPrompt}
          onReferenceFilesChange={setReferenceFiles}
          onSelectedEndpointChange={setSelectedEndpoint}
        />

        {preparedIntent && generationState === "idle" ? (
          <p className="intent-status" role="status">
            Exact prompt prepared. Review the quota before generation.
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
    </AppShell>
  );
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
