import type {
  ExclusionRule,
  PositiveReframeRecord,
  PromptDNA,
} from "../../prompt-dna/src";
import type {
  CompatibilityDiagnostic,
  CompatibilityReport,
} from "../../compatibility-engine/src";

export interface PositiveReframingResult {
  records: PositiveReframeRecord[];
  instructions: string[];
}

const NEGATIVE_COMMAND =
  /\b(do not|don't|never|avoid|exclude|without|no)\b/i;

export function createPositiveReframing(
  dna: PromptDNA,
  report?: CompatibilityReport,
): PositiveReframingResult {
  const candidates: Array<{
    sourceRuleId: string;
    originalRestriction: string;
    positiveInstruction: string;
  }> = [];

  for (const exclusion of dna.exclusions) {
    candidates.push(reframeExclusion(exclusion));
  }
  for (const diagnostic of report?.diagnostics ?? []) {
    const instruction = reframeDiagnostic(diagnostic);
    if (instruction) {
      candidates.push({
        sourceRuleId: diagnostic.id,
        originalRestriction: diagnostic.message,
        positiveInstruction: instruction,
      });
    }
  }

  const seen = new Set<string>();
  const records = candidates
    .filter((candidate) => {
      const key = `${candidate.sourceRuleId}:${candidate.positiveInstruction}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((candidate, index) => ({
      id: `reframe:${slug(candidate.sourceRuleId)}:${index + 1}`,
      sourceRuleId: candidate.sourceRuleId,
      originalRestriction: candidate.originalRestriction,
      positiveInstruction: assertPositive(candidate.positiveInstruction),
      status: "proposed" as const,
    }));

  return {
    records,
    instructions: records.map((record) => record.positiveInstruction),
  };
}

function reframeExclusion(exclusion: ExclusionRule): {
  sourceRuleId: string;
  originalRestriction: string;
  positiveInstruction: string;
} {
  const value = exclusion.value.toLowerCase();
  let instruction: string;
  if (/\b(platform|thick|chunky|dad sneaker|wedge|lug|hiking|foam sole)\b/.test(value)) {
    instruction =
      "Style the footwear with a sleek, close-to-ground silhouette and a thin, refined sole.";
  } else if (/\b(gore|blood|graphic)\b/.test(value)) {
    instruction =
      "Present the creature with intact, non-graphic surfaces and cinematic tension conveyed through pose, lighting, and atmosphere.";
  } else if (/\b(child|minor|young-looking)\b/.test(value)) {
    instruction =
      "Present a clearly mature adult subject with professional editorial styling and age-unambiguous features.";
  } else if (/\b(text|logo|watermark)\b/.test(value)) {
    instruction =
      "Keep surfaces visually clean, using image-led graphics and intentional unlettered design details.";
  } else {
    instruction =
      "Emphasize the approved visual direction with coherent subject details, materials, lighting, and composition.";
  }
  return {
    sourceRuleId: exclusion.id,
    originalRestriction: exclusion.value,
    positiveInstruction: instruction,
  };
}

function reframeDiagnostic(
  diagnostic: CompatibilityDiagnostic,
): string | null {
  switch (diagnostic.code) {
    case "prohibited-footwear":
      return "Style the footwear with a sleek, close-to-ground silhouette and a thin, refined sole.";
    case "adult-editorial-required":
      return "Present a clearly adult model in professionally styled, non-explicit editorial fashion with age-unambiguous features.";
    case "human-creature-profile-mismatch":
    case "human-creature-reference-conflict":
      return "Render the human and creature as visually distinct subjects, each with its own identity, anatomy, materials, pose, and reference influence.";
    case "vehicle-layer-mismatch":
    case "vehicle-identity-mismatch":
      return "Keep the base vehicle identity, paint, wrap, livery, and decals as explicit independent layers with coherent placement.";
    case "camera-conflict":
      return "Use one clear camera hierarchy with a single lens character, viewpoint, and framing priority.";
    case "style-overload":
      return "Establish one primary visual style, one supporting style, and restrained accent influences.";
    case "environment-conflict":
      return "Build one physically coherent environment with compatible weather, lighting, surfaces, and spatial cues.";
    case "bank-conflict":
      return "Emphasize the preserved higher-priority selection and harmonize supporting details around it.";
    default:
      return null;
  }
}

function assertPositive(instruction: string): string {
  if (NEGATIVE_COMMAND.test(instruction)) {
    throw new Error("Positive reframing instructions must use direct visual language");
  }
  return instruction;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "rule";
}

