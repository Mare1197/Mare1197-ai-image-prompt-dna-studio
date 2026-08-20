"use client";

import {
  Blocks,
  Boxes,
  Focus,
  ImagePlus,
  LockKeyhole,
  Sparkles,
} from "lucide-react";
import { composeProviderBoundText } from "./prompt-dock";
import type {
  SelectedReference,
  StudioContext,
} from "../studio-store";

interface StudioContextPanelProps {
  context: StudioContext;
  prompt: string;
  references: readonly SelectedReference[];
  onOpenContext: () => void;
  onOpenReferences: () => void;
}

export function StudioContextPanel({
  context,
  prompt,
  references,
  onOpenContext,
  onOpenReferences,
}: StudioContextPanelProps) {
  const activeCleanPrompt = composeProviderBoundText(prompt, context);

  return (
    <div className="studio-context-panel">
      <section>
        <p className="context-panel-kicker">Current draft</p>
        <h2>Prompt Architect</h2>
        <p>
          Shape the prompt in the dock. Transformations are staged for review,
          and generation remains explicit.
        </p>
        <button
          className="context-panel-primary"
          onClick={() => document.getElementById("studio-prompt")?.focus()}
          type="button"
        >
          <Focus aria-hidden="true" size={15} />
          Focus raw prompt
        </button>
      </section>

      <dl className="studio-context-metrics">
        <div>
          <dt>Raw prompt</dt>
          <dd>{prompt.trim() ? `${prompt.trim().length} characters` : "Empty"}</dd>
        </div>
        <div>
          <dt>Active clean prompt</dt>
          <dd>{activeCleanPrompt.trim() ? "Visible in dock" : "Waiting"}</dd>
        </div>
        <div>
          <dt>References</dt>
          <dd>{references.length}</dd>
        </div>
      </dl>

      <section className="studio-context-section">
        <h3>Prompt layers</h3>
        <button onClick={onOpenContext} type="button">
          <Blocks aria-hidden="true" size={15} />
          <span>
            <strong>Context & direction</strong>
            <small>
              {context.projectIntent || context.visualDirection
                ? "Included in active prompt"
                : "No context added"}
            </small>
          </span>
        </button>
        <button onClick={onOpenReferences} type="button">
          <ImagePlus aria-hidden="true" size={15} />
          <span>
            <strong>Reference images</strong>
            <small>
              {references.length
                ? `${references.length} attached`
                : "Upload or choose saved assets"}
            </small>
          </span>
        </button>
      </section>

      <section className="studio-context-section">
        <h3>Structured control</h3>
        <a href="/banks">
          <Boxes aria-hidden="true" size={15} />
          <span>
            <strong>Browse visual banks</strong>
            <small>Search, select, lock, exclude, and favorite entries</small>
          </span>
        </a>
        <div className="context-panel-note">
          <LockKeyhole aria-hidden="true" size={15} />
          <p>
            Lock indicators stay explicit and persisted. Suggestions never
            overwrite the raw prompt until you apply them.
          </p>
        </div>
      </section>

      <a className="context-panel-design-link" href="/design-lab">
        <Sparkles aria-hidden="true" size={14} />
        Open UI design showcase
      </a>
    </div>
  );
}
