"use client";

import {
  Check,
  Clipboard,
  Copy,
  Hammer,
  Save,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  Wrench,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { PromptQualityReport } from "@studio/prompt-quality";

export type PromptArchitectAction =
  | "rewrite"
  | "improve"
  | "build"
  | "positive-reframe"
  | "repair";

interface PromptProposal {
  action: PromptArchitectAction | "variation";
  label: string;
  value: string;
}

interface PromptArchitectToolbarProps {
  prompt: string;
  activeCleanPrompt: string;
  onApplyPrompt: (prompt: string) => void;
  onSavePrompt: () => Promise<void> | void;
  onStatus: (message: string) => void;
  qualityReport?: PromptQualityReport | null;
}

const actions: Array<{
  action: PromptArchitectAction;
  label: string;
  icon: typeof Sparkles;
}> = [
  { action: "rewrite", label: "Rewrite", icon: WandSparkles },
  { action: "improve", label: "Improve", icon: Sparkles },
  { action: "build", label: "Build", icon: Hammer },
  {
    action: "positive-reframe",
    label: "Positive Reframe",
    icon: ShieldCheck,
  },
  { action: "repair", label: "Repair", icon: Wrench },
];

const variationDirections = [
  {
    label: "Cinematic",
    instruction:
      "cinematic framing, deliberate depth, and motivated scene lighting",
  },
  {
    label: "Editorial",
    instruction:
      "editorial composition, controlled styling, and polished visual rhythm",
  },
  {
    label: "Camera",
    instruction:
      "a clearly described camera position, framing, and lens character",
  },
  {
    label: "Lighting",
    instruction:
      "a coherent key, fill, and environmental lighting relationship",
  },
  {
    label: "Creative",
    instruction:
      "one bold but compatible visual interpretation without changing the subject",
  },
] as const;

export function PromptArchitectToolbar({
  prompt,
  activeCleanPrompt,
  onApplyPrompt,
  onSavePrompt,
  onStatus,
  qualityReport,
}: PromptArchitectToolbarProps) {
  const [proposal, setProposal] = useState<PromptProposal | null>(null);
  const [variationsOpen, setVariationsOpen] = useState(false);
  const disabled = !prompt.trim();

  const proposalChanged = useMemo(
    () => proposal !== null && proposal.value.trim() !== prompt.trim(),
    [prompt, proposal],
  );

  const stageAction = (action: PromptArchitectAction) => {
    const next = createPromptProposal(action, prompt, qualityReport);
    setVariationsOpen(false);
    if (next.value === prompt.trim()) {
      setProposal(null);
      onStatus(`${next.label} found no safe local changes to propose.`);
      return;
    }
    setProposal(next);
    onStatus(`${next.label} suggestion ready for review.`);
  };

  const copyActivePrompt = async () => {
    if (!activeCleanPrompt) return;
    try {
      await navigator.clipboard.writeText(activeCleanPrompt);
      onStatus("Active clean prompt copied.");
    } catch {
      onStatus("Clipboard access was unavailable.");
    }
  };

  return (
    <section
      aria-label="Prompt Architect actions"
      className="prompt-architect-actions"
    >
      <div className="prompt-architect-action-row">
        <div aria-label="Prompt transformation actions" role="group">
          {actions.map(({ action, icon: Icon, label }) => (
            <button
              disabled={disabled}
              key={action}
              onClick={() => stageAction(action)}
              type="button"
            >
              <Icon aria-hidden="true" size={14} />
              {label}
            </button>
          ))}
        </div>
        <div aria-label="Prompt file actions" role="group">
          <button
            disabled={disabled}
            onClick={() => void onSavePrompt()}
            type="button"
          >
            <Save aria-hidden="true" size={14} />
            Save
          </button>
          <button
            disabled={!activeCleanPrompt}
            onClick={() => void copyActivePrompt()}
            type="button"
          >
            <Copy aria-hidden="true" size={14} />
            Copy
          </button>
          <button
            aria-expanded={variationsOpen}
            disabled={disabled}
            onClick={() => {
              setProposal(null);
              setVariationsOpen((open) => !open);
            }}
            type="button"
          >
            <Clipboard aria-hidden="true" size={14} />
            Variations
          </button>
        </div>
      </div>
      {qualityReport ? (
        <div className="prompt-quality-summary" aria-label="Prompt quality">
          <strong>Prompt score {qualityReport.score}/100</strong>
          <span>
            {qualityReport.issues.length
              ? `${qualityReport.issues.length} actionable refinement${
                  qualityReport.issues.length === 1 ? "" : "s"
                }`
              : "Ready with no lint findings"}
          </span>
        </div>
      ) : null}

      {variationsOpen ? (
        <div
          aria-label="Default variation directions"
          className="variation-direction-list"
          role="group"
        >
          <p>
            Stage one direction for review. Applying it updates only the
            editable prompt draft.
          </p>
          <div>
            {variationDirections.map((variation) => (
              <button
                key={variation.label}
                onClick={() => {
                  setProposal({
                    action: "variation",
                    label: `${variation.label} variation`,
                    value: `${repairPrompt(prompt)}\n\nDirection: ${variation.instruction}.`,
                  });
                  setVariationsOpen(false);
                  onStatus(
                    `${variation.label} variation staged for review.`,
                  );
                }}
                type="button"
              >
                {variation.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {proposal ? (
        <div className="prompt-proposal" role="region" aria-label={proposal.label}>
          <header>
            <div>
              <span>Review before applying</span>
              <strong>{proposal.label}</strong>
            </div>
            <button
              aria-label={`Dismiss ${proposal.label}`}
              onClick={() => setProposal(null)}
              type="button"
            >
              <X aria-hidden="true" size={14} />
            </button>
          </header>
          <label>
            <span>Proposed prompt</span>
            <textarea
              onChange={(event) =>
                setProposal({ ...proposal, value: event.target.value })
              }
              rows={4}
              value={proposal.value}
            />
          </label>
          <footer>
            <span>Your raw prompt is unchanged.</span>
            <button
              disabled={!proposalChanged || !proposal.value.trim()}
              onClick={() => {
                onApplyPrompt(proposal.value.trim());
                onStatus(`${proposal.label} applied to the active draft.`);
                setProposal(null);
              }}
              type="button"
            >
              <Check aria-hidden="true" size={14} />
              Apply suggestion
            </button>
          </footer>
        </div>
      ) : null}
    </section>
  );
}

export function createPromptProposal(
  action: PromptArchitectAction,
  prompt: string,
  qualityReport?: PromptQualityReport | null,
): PromptProposal {
  const repaired = repairPrompt(prompt);
  switch (action) {
    case "rewrite":
      return {
        action,
        label: "Rewrite",
        value: sentenceCase(repaired),
      };
    case "improve":
      return {
        action,
        label: "Improve",
        value: `${sentenceCase(repaired)}\n\nUse clear spatial relationships, readable depth, and coherent motivated lighting while preserving the described subject.`,
      };
    case "build":
      return {
        action,
        label: "Build",
        value: [
          `Subject and intent: ${repaired}`,
          "Composition: keep every subject readable with a deliberate visual hierarchy.",
          "Environment and light: use coherent scene depth and physically plausible light relationships.",
        ].join("\n"),
      };
    case "positive-reframe":
      return {
        action,
        label: "Positive Reframe",
        value: positivelyReframe(repaired),
      };
    case "repair":
      {
        const repairs = qualityReport?.issues
          .map((issue) => issue.repair.trim())
          .filter(Boolean)
          .slice(0, 3);
        const repairDirection = repairs?.length
          ? `\n\nQuality direction: ${repairs.join(" ")}`
          : "";
      return {
        action,
        label: "Repair",
        value: `${repaired}${repairDirection}`,
      };
      }
  }
}

function repairPrompt(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/([,.;!?])\1+/g, "$1")
    .trim();
}

function sentenceCase(value: string): string {
  if (!value) return value;
  const normalized = value[0].toLocaleUpperCase("en") + value.slice(1);
  return /[.!?]$/.test(normalized) ? normalized : `${normalized}.`;
}

function positivelyReframe(value: string): string {
  return value
    .replace(
      /\b(?:do not|don't)\s+change the car\b/gi,
      "preserve the exact vehicle model, generation, body shape, modifications, wheels, stance, paint, wrap, livery, decals, and placement",
    )
    .replace(
      /\b(?:do not|don't)\s+merge (?:the )?subjects\b/gi,
      "render every subject as a separate body and silhouette with an independent pose and position",
    )
    .replace(
      /\bno thick soles?\b/gi,
      "use only flat, slim, traditionally proportioned sneaker soles or slim high heels",
    );
}
