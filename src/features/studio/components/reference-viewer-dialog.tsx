"use client";
/* Local content-addressed Blob URLs cannot use the Next image optimizer. */
/* eslint-disable @next/next/no-img-element */

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ReferenceRole } from "@/domain/generations/types";
import {
  getLocalAssetDetail,
  localAssetObjectUrl,
  type LocalAssetSummary,
} from "@/features/assets/local-assets";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { SelectedReference } from "../studio-store";

export const referenceRoleOptions: Array<{
  value: ReferenceRole;
  label: string;
}> = [
  { value: "generalInspiration", label: "General inspiration" },
  { value: "style", label: "Style" },
  { value: "composition", label: "Composition" },
  { value: "characterIdentity", label: "Character identity" },
  { value: "productIdentity", label: "Product identity" },
  { value: "pose", label: "Pose" },
  { value: "cameraAngle", label: "Camera angle" },
  { value: "lighting", label: "Lighting" },
  { value: "colorPalette", label: "Color palette" },
  { value: "background", label: "Background" },
  { value: "texture", label: "Texture" },
  { value: "material", label: "Material" },
  { value: "selectedDetail", label: "Selected detail" },
];

interface ViewerItem {
  summary: LocalAssetSummary;
  url: string;
}

interface ReferenceViewerDialogProps {
  activeVersionId: string | null;
  references: readonly SelectedReference[];
  onActiveVersionChange: (versionId: string | null) => void;
  onReferencesChange: (references: readonly SelectedReference[]) => void;
}

export function ReferenceViewerDialog({
  activeVersionId,
  references,
  onActiveVersionChange,
  onReferencesChange,
}: ReferenceViewerDialogProps) {
  const [items, setItems] = useState<ViewerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const referenceKey = references
    .map((reference) => reference.assetId)
    .join("\u001f");

  useEffect(() => {
    if (!activeVersionId || references.length === 0) return;
    let cancelled = false;
    const createdUrls: string[] = [];
    void Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setLoading(true);
        return Promise.allSettled(
          references.map(async (reference) => {
            const detail = await getLocalAssetDetail(reference.assetId);
            const url = await localAssetObjectUrl(detail.summary);
            if (!url) return null;
            createdUrls.push(url);
            return { summary: detail.summary, url };
          }),
        );
      })
      .then((loaded) => {
        if (cancelled || !loaded) return;
        setItems(
          loaded.flatMap((result) =>
            result.status === "fulfilled" && result.value
              ? [result.value]
              : [],
          ),
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      for (const url of createdUrls) URL.revokeObjectURL(url);
    };
    // Roles are session state; media only reloads when asset membership changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVersionId ? referenceKey : "", Boolean(activeVersionId)]);

  const activeIndex = Math.max(
    0,
    references.findIndex(
      (reference) => reference.versionId === activeVersionId,
    ),
  );
  const activeReference = references[activeIndex] ?? null;
  const activeItem = activeReference
    ? items.find((item) => item.summary.assetId === activeReference.assetId) ??
      null
    : null;
  const canNavigate = references.length > 1;

  const showAt = (index: number) => {
    if (references.length === 0) {
      onActiveVersionChange(null);
      return;
    }
    const wrappedIndex =
      (index + references.length) % references.length;
    onActiveVersionChange(references[wrappedIndex].versionId);
  };

  const removeActive = () => {
    if (!activeReference) return;
    const remaining = references.filter(
      (reference) => reference.versionId !== activeReference.versionId,
    );
    onReferencesChange(remaining);
    onActiveVersionChange(
      remaining.length > 0
        ? remaining[Math.min(activeIndex, remaining.length - 1)].versionId
        : null,
    );
  };

  const activeRoleLabel =
    referenceRoleOptions.find(
      (option) => option.value === activeReference?.role,
    )?.label ?? "General inspiration";

  return (
    <Dialog
      open={activeVersionId !== null}
      onOpenChange={(open) => {
        if (!open) onActiveVersionChange(null);
      }}
    >
      <DialogContent
        className="reference-viewer-dialog"
        onKeyDown={(event) => {
          if (
            event.target instanceof HTMLSelectElement ||
            event.target instanceof HTMLInputElement ||
            !canNavigate
          ) {
            return;
          }
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            showAt(activeIndex - 1);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            showAt(activeIndex + 1);
          }
        }}
      >
        <header className="reference-viewer-header">
          <div>
            <p className="layer-kicker">
              Reference {activeIndex + 1} of {references.length}
            </p>
            <DialogTitle>
              {activeReference?.title ?? "Reference preview"}
            </DialogTitle>
            <DialogDescription>
              Inspect the source image and choose exactly how this reference
              should guide generation.
            </DialogDescription>
          </div>
          <div className="reference-viewer-navigation">
            <button
              aria-label="Previous reference"
              disabled={!canNavigate}
              onClick={() => showAt(activeIndex - 1)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={17} />
            </button>
            <button
              aria-label="Next reference"
              disabled={!canNavigate}
              onClick={() => showAt(activeIndex + 1)}
              type="button"
            >
              <ChevronRight aria-hidden="true" size={17} />
            </button>
            <DialogClose asChild>
              <button aria-label="Close reference preview" type="button">
                <X aria-hidden="true" size={17} />
              </button>
            </DialogClose>
          </div>
        </header>

        <div className="reference-viewer-body">
          <div className="reference-viewer-canvas">
            {loading ? (
              <div className="reference-viewer-loading" role="status">
                <LoaderCircle aria-hidden="true" className="spin" size={24} />
                Loading local reference
              </div>
            ) : activeItem ? (
              <img alt={activeReference?.title ?? "Reference"} src={activeItem.url} />
            ) : (
              <p role="alert">The saved reference image is unavailable.</p>
            )}
          </div>

          <aside
            aria-label={`Reference settings for ${activeReference?.title ?? "image"}`}
            className="reference-viewer-inspector"
          >
            <div className="reference-viewer-field">
              <label htmlFor="reference-viewer-role">Use this reference as</label>
              <select
                id="reference-viewer-role"
                onChange={(event) => {
                  if (!activeReference) return;
                  onReferencesChange(
                    references.map((reference) =>
                      reference.versionId === activeReference.versionId
                        ? {
                            ...reference,
                            role: event.target.value as ReferenceRole,
                          }
                        : reference,
                    ),
                  );
                }}
                value={activeReference?.role ?? "generalInspiration"}
              >
                {referenceRoleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p>
                {activeRoleLabel} applies only to this image. Other references
                keep their own intent.
              </p>
            </div>

            {activeItem ? (
              <dl className="reference-viewer-metadata">
                <div>
                  <dt>Stored</dt>
                  <dd>Local browser workspace</dd>
                </div>
                <div>
                  <dt>Revision</dt>
                  <dd>v{activeItem.summary.revision}</dd>
                </div>
                <div>
                  <dt>Added</dt>
                  <dd>
                    {new Date(activeItem.summary.createdAt).toLocaleDateString()}
                  </dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{activeItem.summary.mimeType ?? "Image"}</dd>
                </div>
              </dl>
            ) : null}

            <div className="reference-viewer-actions">
              <button
                disabled={!activeItem}
                onClick={() => {
                  if (activeItem) {
                    window.open(activeItem.url, "_blank", "noopener");
                  }
                }}
                type="button"
              >
                <ExternalLink aria-hidden="true" size={15} />
                Open original
              </button>
              <button
                className="reference-viewer-remove"
                onClick={removeActive}
                type="button"
              >
                <Trash2 aria-hidden="true" size={15} />
                Remove from prompt
              </button>
            </div>
          </aside>
        </div>

        {references.length > 1 ? (
          <div
            aria-label="Selected reference images"
            className="reference-viewer-filmstrip"
          >
            {references.map((reference) => {
              const item = items.find(
                (candidate) =>
                  candidate.summary.assetId === reference.assetId,
              );
              return (
                <button
                  aria-label={`View ${reference.title}`}
                  aria-pressed={reference.versionId === activeVersionId}
                  key={reference.versionId}
                  onClick={() => onActiveVersionChange(reference.versionId)}
                  type="button"
                >
                  {item ? <img alt="" src={item.url} /> : null}
                  <span>{reference.title}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
