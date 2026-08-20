import { addressesOverlap, mutatePromptDNA, type DnaAddress, type PromptDNA } from "../../prompt-dna/src";
import { composePrompt } from "../../prompt-composer/src";
import type { PromptVersionId } from "../../shared-types/src";
import type {
  DefaultVariationCandidates,
  PersistedVariation,
  PersistVariationOptions,
  VariationAxis,
  VariationRequest,
  VariationResult,
} from "./types";
import { DEFAULT_VARIATION_BRANCHES } from "./types";

const AXIS_PATHS: Record<VariationAxis, readonly RegExp[]> = {
  cinematic: [/^\/(styles|effects|mood|lighting|camera|composition)/],
  editorial: [/^\/(styles|camera|composition|lighting)/, /^\/(wardrobe|footwear|pose|styleSelections)/],
  camera: [/^\/(camera|composition)/],
  lighting: [/^\/(lighting|palette|mood)/],
  creative: [/^\/(styles|effects|materials|environment|palette|mood)/],
  wardrobe: [/^\/wardrobe/],
  lingerie: [/^\/wardrobe/],
  footwear: [/^\/footwear/],
  character: [/^\/(identity|appearance|pose|styleSelections)/],
  monster: [/^\/(identity|anatomy|pose|styleSelections)/],
  "monster-scale": [/^\/scale/],
  "monster-material": [/^\/surface/],
  vehicle: [/^\/baseVehicle/],
  modification: [/^\/modification/],
  wheels: [/^\/wheels/],
  paint: [/^\/paint/],
  wrap: [/^\/wrap/],
  livery: [/^\/livery/],
  decals: [/^\/decals/],
  composition: [/^\/composition/],
  location: [/^\/environment/],
  weather: [/^\/environment/],
  palette: [/^\/palette/],
  mood: [/^\/mood/],
  style: [/^\/(styles|styleSelections)/],
  effects: [/^\/effects/],
  realism: [/^\/(styles|effects|materials)/],
  detail: [/^\/(effects|materials|camera|composition)/],
  luxury: [/^\/(styles|materials|lighting|palette|wardrobe|modification|paint|wheels)/],
  aggression: [/^\/(mood|effects|camera|composition|pose|modification)/],
  "experimental-intensity": [/^\/(styles|effects|materials|palette|mood|environment)/],
};

export function generateVariation(
  parent: PromptDNA,
  request: VariationRequest,
): VariationResult {
  if (request.operations.length === 0) {
    throw new Error("A variation requires at least one explicit operation");
  }
  for (const operation of request.operations) {
    if (!request.allowedTargets.some((target) => contains(target, operation.target))) {
      throw new Error("Variation operation falls outside its change-only scope");
    }
    if (!axisAllows(request.axis, operation.target)) {
      throw new Error(
        `Variation axis ${request.axis} cannot change ${operation.target.path}`,
      );
    }
  }
  const now = request.now ?? new Date().toISOString();
  const candidate = structuredClone(parent);
  candidate.id = request.id;
  candidate.activeVersionId = null;
  candidate.createdAt = now;
  candidate.updatedAt = now;
  const mutation = mutatePromptDNA(candidate, request.operations, {
    allowedTargets: request.allowedTargets,
    now,
  });
  if (!mutation.applied) {
    throw new Error(
      `Variation could not be applied: ${mutation.issues.map((issue) => issue.message).join("; ")}`,
    );
  }
  const changed = uniqueAddresses(
    mutation.changes
      .filter((change) => JSON.stringify(change.before) !== JSON.stringify(change.after))
      .map((change) => change.target),
  );
  if (changed.length === 0) {
    throw new Error("Variation operations produced no meaningful DNA change");
  }
  const locked = uniqueAddresses(
    mutation.dna.directives
      .filter((directive) => directive.lock !== "none")
      .map((directive) => directive.target),
  );
  const preserved = enumerateMajorAddresses(parent).filter(
    (target) => !changed.some((change) => addressesOverlap(target, change)),
  );
  const parentVersionId =
    request.parentVersionId === undefined
      ? parent.activeVersionId
      : request.parentVersionId;
  const dna: PromptDNA = {
    ...mutation.dna,
    variation: {
      parentDnaId: parent.id,
      parentVersionId,
      branchName: request.branchName,
      variationNumber: request.variationNumber,
      changed,
      preserved,
      locked,
    },
  };
  return {
    parentDnaId: parent.id,
    parentVersionId,
    axis: request.axis,
    branchName: request.branchName,
    variationNumber: request.variationNumber,
    dna,
    changed,
    preserved,
    locked,
  };
}

export function generateDefaultVariationBundle(
  parent: PromptDNA,
  candidates: DefaultVariationCandidates,
  options: { parentVersionId?: PromptVersionId | null; now?: string } = {},
): VariationResult[] {
  return DEFAULT_VARIATION_BRANCHES.map((branchName) =>
    generateVariation(parent, {
      axis: branchName.toLowerCase() as VariationAxis,
      branchName,
      variationNumber: 1,
      id: candidates[branchName].id,
      operations: candidates[branchName].operations,
      allowedTargets: candidates[branchName].allowedTargets,
      parentVersionId: options.parentVersionId,
      now: options.now,
    }),
  );
}

export async function persistVariation(
  variation: VariationResult,
  options: PersistVariationOptions,
): Promise<PersistedVariation> {
  const composition = composePrompt(variation.dna, {
    bankEntries: options.bankEntries,
  });
  const version = await options.history.save({
    promptId: options.promptId,
    dna: variation.dna,
    composition,
    title: options.title ?? `${variation.branchName} variation`,
    kind: "branch",
    direction: variation.branchName,
    parentStorageId: variation.parentVersionId,
    now: variation.dna.updatedAt,
  });
  return { variation, version };
}

function axisAllows(axis: VariationAxis, target: DnaAddress): boolean {
  return AXIS_PATHS[axis].some((pattern) => pattern.test(target.path));
}

function contains(container: DnaAddress, candidate: DnaAddress): boolean {
  if (container.scope !== candidate.scope) return false;
  if (
    container.scope !== "document" &&
    candidate.scope !== "document" &&
    container.id !== candidate.id
  ) {
    return false;
  }
  return (
    candidate.path === container.path ||
    candidate.path.startsWith(`${container.path}/`)
  );
}

function enumerateMajorAddresses(dna: PromptDNA): DnaAddress[] {
  const documentPaths = [
    "/goal",
    "/environment",
    "/camera",
    "/composition",
    "/lighting",
    "/palette",
    "/mood",
    "/styles",
    "/effects",
    "/materials",
    "/references",
    "/positiveReframing",
    "/outputSettings",
  ] as const;
  const addresses: DnaAddress[] = documentPaths.map((path) => ({
    scope: "document",
    path,
  }));
  for (const human of dna.humans) {
    for (const path of ["/identity", "/appearance", "/wardrobe", "/footwear", "/pose", "/styleSelections"] as const) {
      addresses.push({ scope: "human", id: human.id, path });
    }
  }
  for (const creature of dna.creatures) {
    for (const path of ["/identity", "/anatomy", "/scale", "/surface", "/pose", "/styleSelections"] as const) {
      addresses.push({ scope: "creature", id: creature.id, path });
    }
  }
  for (const vehicle of dna.vehicles) {
    for (const path of ["/baseVehicle", "/modification", "/wheels", "/paint", "/wrap", "/livery", "/decals", "/styleSelections"] as const) {
      addresses.push({ scope: "vehicle", id: vehicle.id, path });
    }
  }
  return addresses;
}

function uniqueAddresses(addresses: readonly DnaAddress[]): DnaAddress[] {
  const seen = new Set<string>();
  return addresses.filter((address) => {
    const key =
      address.scope === "document"
        ? `document${address.path}`
        : `${address.scope}:${address.id}${address.path}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
