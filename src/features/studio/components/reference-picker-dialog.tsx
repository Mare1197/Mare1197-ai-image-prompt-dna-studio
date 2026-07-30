"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ReferenceRole } from "@/domain/generations/types";
import {
  listSavedReferences,
  type LocalReferenceSummary,
} from "@/features/assets/local-assets";
import { ImagePlus, Maximize2, X } from "lucide-react";
import type { RefObject } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  importReferenceFiles,
  mergeSelectedReferences,
} from "../reference-import";
import type {
  PromptLayer,
  SelectedReference,
} from "../studio-store";
import {
  referenceRoleOptions,
  ReferenceViewerDialog,
} from "./reference-viewer-dialog";

interface ReferencePickerDialogProps {
  openLayer: PromptLayer;
  references: readonly SelectedReference[];
  triggerRef: RefObject<HTMLButtonElement | null>;
  onOpenLayerChange: (layer: PromptLayer) => void;
  onReferencesChange: (references: readonly SelectedReference[]) => void;
}

export function ReferencePickerDialog({
  openLayer,
  references,
  triggerRef,
  onOpenLayerChange,
  onReferencesChange,
}: ReferencePickerDialogProps) {
  const [saved, setSaved] = useState<LocalReferenceSummary[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [viewingVersionId, setViewingVersionId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setSaved(await listSavedReferences());
  }, []);

  useEffect(() => {
    if (openLayer !== "references") return;
    const timeout = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timeout);
  }, [openLayer, refresh]);

  const selectFiles = async (
    files: Iterable<File> | null,
    closeAfter: boolean,
  ) => {
    const actualFiles = Array.from(files ?? []);
    if (actualFiles.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const imported = await importReferenceFiles(actualFiles);
      if (imported.references.length > 0) {
        onReferencesChange(
          mergeSelectedReferences(references, imported.references),
        );
        await refresh();
      }
      const successMessage =
        imported.references.length > 0
          ? `${imported.references.length} reference${imported.references.length === 1 ? "" : "s"} saved locally.`
          : null;
      const errorMessage =
        imported.errors.length > 0
          ? `${imported.errors.length} file${imported.errors.length === 1 ? "" : "s"} skipped: ${imported.errors[0]}`
          : null;
      setMessage([successMessage, errorMessage].filter(Boolean).join(" "));
      if (closeAfter && imported.references.length > 0) {
        onOpenLayerChange(null);
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Reference import failed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const pasteFromClipboardData = (
    clipboardData: DataTransfer,
    closeAfter: boolean,
  ) => {
    const files = Array.from(clipboardData.files);
    if (files.length === 0) {
      for (const item of Array.from(clipboardData.items)) {
        if (!item.type.startsWith("image/")) continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length === 0) {
      setMessage("Copy an image, focus Paste image, then press Ctrl+V.");
      return;
    }
    void selectFiles(files, closeAfter);
  };

  const toggleSavedReference = (item: LocalReferenceSummary) => {
    const selected = references.some(
      (reference) => reference.versionId === item.versionId,
    );
    onReferencesChange(
      selected
        ? references.filter(
            (reference) => reference.versionId !== item.versionId,
          )
        : [
            ...references,
            {
              assetId: item.assetId,
              versionId: item.versionId,
              title: item.title,
              role: "generalInspiration",
            },
          ],
    );
  };

  const filtered = saved.filter((item) =>
    item.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <Popover
        open={openLayer === "add-images"}
        onOpenChange={(open) =>
          onOpenLayerChange(open ? "add-images" : null)
        }
      >
        <PopoverTrigger asChild>
          <Button ref={triggerRef} type="button" variant="dock">
            Add images
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Add images"
          className="add-images-popover"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <p className="layer-kicker">Reference source</p>
          <Input
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label="Upload from device — choose reference image files"
            className="reference-file-control"
            disabled={busy}
            multiple
            onChange={(event) => {
              const input = event.currentTarget;
              void selectFiles(input.files, true).finally(() => {
                input.value = "";
              });
            }}
            role="button"
            type="file"
          />
          <Button
            disabled={busy}
            onClick={() =>
              setMessage("Now press Ctrl+V to paste the copied image.")
            }
            onPaste={(event) => {
              event.preventDefault();
              pasteFromClipboardData(event.clipboardData, true);
            }}
            type="button"
            variant="quiet"
          >
            Paste image (Ctrl+V)
          </Button>
          <Button
            onClick={() => onOpenLayerChange("references")}
            type="button"
            variant="quiet"
          >
            Select saved references
          </Button>
          {message ? (
            <p className="reference-message" role="status">
              {message}
            </p>
          ) : null}
        </PopoverContent>
      </Popover>

      <Dialog
        open={openLayer === "references"}
        onOpenChange={(open) =>
          onOpenLayerChange(open ? "references" : null)
        }
      >
        <DialogContent
          className="reference-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <header className="layer-header">
            <div>
              <p className="layer-kicker">Local asset library</p>
              <DialogTitle>Saved references</DialogTitle>
              <DialogDescription>
                Imports are content-addressed local assets and remain reusable
                after refresh.
              </DialogDescription>
            </div>
            <DialogClose asChild>
              <Button
                aria-label="Close saved references"
                type="button"
                variant="quiet"
              >
                Done
              </Button>
            </DialogClose>
          </header>

          <div className="reference-toolbar">
            <Input
              aria-label="Search saved references"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search saved references"
              role="searchbox"
              type="search"
              value={search}
            />
            <Input
              accept="image/jpeg,image/png,image/webp,image/gif"
              aria-label="Import saved reference image files"
              className="reference-file-control reference-file-control-compact"
              disabled={busy}
              multiple
              onChange={(event) => {
                const input = event.currentTarget;
                void selectFiles(input.files, false).finally(() => {
                  input.value = "";
                });
              }}
              role="button"
              type="file"
            />
            <Button
              disabled={busy}
              onClick={() =>
                setMessage("Now press Ctrl+V to paste the copied image.")
              }
              onPaste={(event) => {
                event.preventDefault();
                pasteFromClipboardData(event.clipboardData, false);
              }}
              type="button"
              variant="quiet"
            >
              Paste image (Ctrl+V)
            </Button>
          </div>

          {message ? (
            <p className="reference-message" role="status">
              {message}
            </p>
          ) : null}

          {filtered.length > 0 ? (
            <div className="reference-library-grid">
              {filtered.map((item) => {
                const selected = references.some(
                  (reference) => reference.versionId === item.versionId,
                );
                return (
                  <button
                    aria-pressed={selected}
                    className="reference-library-card"
                    key={item.assetId}
                    onClick={() => toggleSavedReference(item)}
                    type="button"
                  >
                    <ImagePlus aria-hidden="true" size={20} />
                    <span>{item.title}</span>
                    <small>{selected ? "Selected" : "Add to prompt"}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <Empty className="library-empty">
              <EmptyTitle>
                {search ? "No matching references" : "No saved references yet"}
              </EmptyTitle>
              <EmptyDescription>
                Import an image once, then reuse it from any Studio session.
              </EmptyDescription>
            </Empty>
          )}
        </DialogContent>
      </Dialog>

      {references.length > 0 ? (
        <div className="reference-chips" aria-label="Selected references">
          <p>
            {references.length} selected reference
            {references.length === 1 ? "" : "s"}
          </p>
          {references.map((reference) => (
            <span className="reference-chip" key={reference.versionId}>
              <button
                aria-label={`View ${reference.title}`}
                className="reference-chip-preview"
                onClick={() => setViewingVersionId(reference.versionId)}
                title={`View ${reference.title}`}
                type="button"
              >
                <Maximize2 aria-hidden="true" size={12} />
                <span>{reference.title}</span>
              </button>
              <label>
                <span className="sr-only">
                  Role for {reference.title}
                </span>
                <select
                  aria-label={`Role for ${reference.title}`}
                  onChange={(event) =>
                    onReferencesChange(
                      references.map((item) =>
                        item.versionId === reference.versionId
                          ? {
                              ...item,
                              role: event.target.value as ReferenceRole,
                            }
                          : item,
                      ),
                    )
                  }
                  value={reference.role}
                >
                  {referenceRoleOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                aria-label={`Remove ${reference.title}`}
                className="reference-chip-remove"
                onClick={() =>
                  onReferencesChange(
                    references.filter(
                      (item) => item.versionId !== reference.versionId,
                    ),
                  )
                }
                type="button"
              >
                <X aria-hidden="true" size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {viewingVersionId ? (
        <ReferenceViewerDialog
          activeVersionId={viewingVersionId}
          references={references}
          onActiveVersionChange={setViewingVersionId}
          onReferencesChange={onReferencesChange}
        />
      ) : null}
    </>
  );
}
