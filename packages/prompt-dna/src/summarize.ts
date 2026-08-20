import type { PromptDNA } from "./types";

export function summarizePromptDNA(dna: PromptDNA): string {
  const lines = [
    dna.goal.title ? `Goal: ${dna.goal.title}` : "Goal: not set",
    dna.originalPrompt
      ? `Original prompt: ${dna.originalPrompt}`
      : "Original prompt: empty",
    `Subjects: ${countLabel(dna.humans.length, "human")}, ${countLabel(
      dna.creatures.length,
      "creature",
    )}, ${countLabel(dna.vehicles.length, "vehicle")}`,
    `Visual direction: ${countLabel(dna.styles.length, "style")}, ${countLabel(
      dna.effects.length,
      "effect",
    )}, ${countLabel(dna.materials.length, "material")}`,
    `References: ${dna.references.length}`,
    `Locks: ${dna.directives.filter((directive) => directive.lock !== "none").length}`,
    `Output: ${dna.outputSettings.presetSize}, ${dna.outputSettings.promptMode}, ${dna.outputSettings.outputCount} image${dna.outputSettings.outputCount === 1 ? "" : "s"}`,
  ];
  if (dna.variation) {
    lines.push(
      `Variation: ${dna.variation.branchName} ${dna.variation.variationNumber} from ${dna.variation.parentDnaId}`,
    );
  }
  return lines.join("\n");
}

function countLabel(count: number, label: string): string {
  return `${count} ${label}${count === 1 ? "" : "s"}`;
}
