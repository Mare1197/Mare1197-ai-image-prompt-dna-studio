"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertTriangle, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import type { PreparedGenerationIntent } from "../studio-store";

interface GenerationConfirmationDialogProps {
  intent: PreparedGenerationIntent | null;
  state: "idle" | "generating" | "saving" | "failed";
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function GenerationConfirmationDialog({
  intent,
  state,
  error,
  onCancel,
  onConfirm,
}: GenerationConfirmationDialogProps) {
  const busy = state === "generating" || state === "saving";

  return (
    <Dialog
      open={intent !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <DialogContent className="generation-confirmation">
        {intent ? (
          <>
            <p className="sr-only" role="status">
              Prompt and settings ready for review.
            </p>
            <div className="layer-header">
              <div>
                <p className="layer-kicker">Final review</p>
                <DialogTitle>Generate with this exact prompt?</DialogTitle>
                <DialogDescription>
                  This sends one confirmed request to the selected hosted provider.
                </DialogDescription>
              </div>
              <span className="confirmation-icon" aria-hidden="true">
                <ShieldCheck size={20} />
              </span>
            </div>

            <div className="confirmation-summary">
              <div>
                <span>Model</span>
                <strong>{intent.endpoint.modelId}</strong>
              </div>
              <div>
                <span>Preset</span>
                <strong>{presetLabel(intent.preset)}</strong>
              </div>
              <div>
                <span>Quota</span>
                <strong>{quotaLabel(intent.endpoint.quotaClass)}</strong>
              </div>
            </div>

            <div className="confirmation-prompt">
              <span>Exact prompt sent</span>
              <p>{intent.finalPrompt.providerBoundText}</p>
              <code>{intent.finalPrompt.sha256.slice(0, 16)}…</code>
            </div>

            {error ? (
              <div className="generation-error" role="alert">
                <AlertTriangle aria-hidden="true" size={17} />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="confirmation-actions">
              <button
                className="quiet-button"
                disabled={state === "saving"}
                onClick={onCancel}
                type="button"
              >
                {busy ? "Cancel request" : "Go back"}
              </button>
              <button
                className="generate-button"
                disabled={busy}
                onClick={onConfirm}
                type="button"
              >
                {busy ? (
                  <LoaderCircle aria-hidden="true" className="spin" size={16} />
                ) : (
                  <Sparkles aria-hidden="true" size={16} />
                )}
                {state === "saving"
                  ? "Saving locally…"
                  : state === "generating"
                    ? "Generating…"
                    : "Generate image"}
              </button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function presetLabel(preset: PreparedGenerationIntent["preset"]): string {
  return {
    square: "Square (1:1)",
    portrait: "Portrait (4:5)",
    story: "Story (9:16)",
    landscape: "Landscape (16:9)",
  }[preset];
}

function quotaLabel(
  quota: PreparedGenerationIntent["endpoint"]["quotaClass"],
): string {
  switch (quota) {
    case "monthly-credit":
      return "Hugging Face account credit";
    case "anonymous-daily-quota":
      return "Provider guest quota";
    case "account-daily-quota":
      return "Provider account quota";
    default:
      return "Provider-defined quota";
  }
}
