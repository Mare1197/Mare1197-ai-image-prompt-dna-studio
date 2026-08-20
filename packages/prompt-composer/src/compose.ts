import { analyzeCompatibility } from "../../compatibility-engine/src";
import { validatePromptDNA } from "../../prompt-dna/src";
import { composeSections } from "./sections";
import type {
  ComposePromptOptions,
  PromptComposition,
} from "./types";
import {
  PromptCompositionBlockedError,
  PromptCompositionSafetyError,
} from "./types";
import { describeLocks } from "./language";

const PROHIBITED_FOOTWEAR =
  /\b(platform shoes?|thick[- ]?soled?|chunky sneakers?|dad sneakers?|thick wedges?|heavy lug soles?|bulky hiking footwear|oversized foam soles?|elevated soles?)\b/i;
const PROVIDER_LANGUAGE = /\b(Hugging Face|Gradio|Sora|Imagen)\b/i;

export function composePrompt(
  input: unknown,
  options: ComposePromptOptions = {},
): PromptComposition {
  const validation = validatePromptDNA(input);
  if (!validation.value || validation.issues.some((issue) => issue.severity === "error")) {
    throw new PromptCompositionSafetyError(
      `Prompt DNA is invalid: ${validation.issues.map((issue) => issue.message).join("; ")}`,
    );
  }
  const dna = validation.value;
  const entries = new Map(
    (options.bankEntries ?? []).map((entry) => [entry.id, entry]),
  );
  const report = analyzeCompatibility(dna, {
    bankEntries: options.bankEntries,
  });
  if (report.diagnostics.length > 0) {
    throw new PromptCompositionBlockedError(report.diagnostics);
  }

  const sections = composeSections({ dna, entries });
  const detailedPrompt = sections.map((section) => section.text).join("\n\n");
  const conciseIds = new Set([
    "goal",
    "humans",
    "creatures",
    "vehicles",
    "environment",
    "camera-composition",
    "lighting-color-mood",
    "visual-direction",
    "critical-constraints",
  ]);
  const concisePrompt = sections
    .filter((section) => conciseIds.has(section.id))
    .map((section) => section.text)
    .join(" ");
  const mode = options.mode ?? dna.outputSettings.promptMode;
  const cleanRenderPrompt =
    mode === "concise" ? concisePrompt : detailedPrompt;
  assertCleanPrompt(cleanRenderPrompt);

  const locks = describeLocks(dna, entries);
  return {
    kind: "CLEAN_RENDER_PROMPT",
    dnaId: dna.id,
    mode,
    cleanRenderPrompt,
    concisePrompt,
    detailedPrompt,
    structuredText: sections
      .map((section) => `${section.title}:\n${section.text}`)
      .join("\n\n"),
    sections,
    preservedLocks: locks.targets,
    acceptedReframingIds: dna.positiveReframing
      .filter((record) => record.status === "accepted")
      .map((record) => record.id)
      .sort(),
  };
}

function assertCleanPrompt(prompt: string): void {
  if (!prompt.trim()) {
    throw new PromptCompositionSafetyError(
      "Prompt DNA did not produce a renderable clean prompt.",
    );
  }
  if (PROHIBITED_FOOTWEAR.test(prompt)) {
    throw new PromptCompositionSafetyError(
      "Composed output contains prohibited thick or elevated footwear language.",
    );
  }
  if (PROVIDER_LANGUAGE.test(prompt)) {
    throw new PromptCompositionSafetyError(
      "Universal prompt output cannot contain provider-specific wording.",
    );
  }
}

