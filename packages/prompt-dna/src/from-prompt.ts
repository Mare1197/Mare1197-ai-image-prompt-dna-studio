import type {
  ProjectId,
  PromptDNAId,
} from "../../shared-types/src";
import { createPromptDNA } from "./create";
import type { PromptDNA } from "./types";

export interface CreatePromptDNAFromRoughInputOptions {
  id?: PromptDNAId;
  projectId?: ProjectId | null;
  projectIntent?: string;
  now?: string;
}

/**
 * Creates valid, provider-neutral Prompt DNA from fragments or an existing
 * prompt. The original text remains source evidence while the goal contains a
 * normalized, composable interpretation.
 */
export function createPromptDNAFromRoughInput(
  roughInput: string,
  options: CreatePromptDNAFromRoughInputOptions = {},
): PromptDNA {
  const originalPrompt = roughInput.trim();
  const normalized = normalizeRoughInput(originalPrompt);
  const projectIntent = options.projectIntent?.trim() ?? "";
  return createPromptDNA({
    id: options.id,
    projectId: options.projectId,
    originalPrompt,
    goal: {
      title: titleFrom(normalized || projectIntent),
      intent: projectIntent
        ? joinIntent(projectIntent, normalized)
        : normalized,
    },
    now: options.now,
  });
}

export function normalizeRoughInput(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

function titleFrom(value: string): string {
  const words = value
    .replace(/[.!?].*$/s, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 10);
  if (words.length === 0) return "";
  const title = words.join(" ");
  return title[0].toLocaleUpperCase("en") + title.slice(1);
}

function joinIntent(projectIntent: string, prompt: string): string {
  if (!prompt) return projectIntent;
  if (projectIntent.toLocaleLowerCase("en") === prompt.toLocaleLowerCase("en")) {
    return projectIntent;
  }
  return `${projectIntent}. Visual brief: ${prompt}`;
}
