import type { JsonValue } from "../../shared-types/src";
import {
  addressesOverlap,
  readAddress,
  type DnaAddress,
  type DnaDirective,
  type PromptDNA,
} from "../../prompt-dna/src";
import { bankEntryMap, collectSelections } from "./selections";
import type {
  CompatibilityBranchProposal,
  CompatibilityDiagnostic,
  CompatibilityOptions,
  CompatibilityRepair,
  CompatibilityReport,
  CompatibilityResolution,
  CompatibilitySelection,
} from "./types";

const PROHIBITED_FOOTWEAR =
  /\b(platform|thick[- ]?sole|chunky|dad sneaker|wedge|lug[- ]?sole|combat boot|hiking footwear|oversized foam|elevated sole)\b/i;
const HUMAN_ROLES = new Set([
  "characterIdentity",
  "face",
  "body",
  "wardrobe",
  "lingerie",
  "footwear",
]);
const CREATURE_ROLES = new Set(["monsterDesign", "monsterSurface"]);

export function analyzeCompatibility(
  dna: PromptDNA,
  options: CompatibilityOptions = {},
): CompatibilityReport {
  const entries = bankEntryMap(options.bankEntries ?? []);
  const selections = collectSelections(dna);
  const diagnostics: CompatibilityDiagnostic[] = [];
  const repairs: CompatibilityRepair[] = [];
  const branches: CompatibilityBranchProposal[] = [];

  detectBankConflicts(dna, selections, entries, diagnostics, repairs, branches);
  detectFootwear(dna, entries, diagnostics, repairs);
  detectAdultEditorial(dna, diagnostics, repairs);
  detectSubjectSeparation(dna, entries, diagnostics);
  detectVehicleConsistency(dna, entries, diagnostics, repairs);
  detectCameraConflicts(dna, diagnostics);
  detectStyleOverload(
    dna,
    options.maxSignificantStyles ?? 3,
    diagnostics,
    repairs,
  );
  detectEnvironmentConflicts(dna, diagnostics);

  diagnostics.sort((left, right) => left.id.localeCompare(right.id));
  repairs.sort((left, right) => left.id.localeCompare(right.id));
  branches.sort((left, right) => left.id.localeCompare(right.id));

  return {
    dnaId: dna.id,
    diagnostics,
    repairs,
    branches,
    hasErrors: diagnostics.some((diagnostic) => diagnostic.severity === "error"),
    requiresUserDecision: diagnostics.some(
      (diagnostic) => diagnostic.requiresUserDecision,
    ),
  };
}

function detectBankConflicts(
  dna: PromptDNA,
  selections: ReturnType<typeof collectSelections>,
  entries: Map<string, NonNullable<CompatibilityOptions["bankEntries"]>[number]>,
  diagnostics: CompatibilityDiagnostic[],
  repairs: CompatibilityRepair[],
  branches: CompatibilityBranchProposal[],
): void {
  const seen = new Set<string>();
  for (const left of selections) {
    const leftEntry = entries.get(left.entryId);
    if (!leftEntry) continue;
    for (const conflictingId of leftEntry.conflictingItems) {
      const right = selections.find((candidate) => candidate.entryId === conflictingId);
      if (!right || right.entryId === left.entryId) continue;
      const pairKey = [left.entryId, right.entryId].sort().join("::");
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);

      const decision = decideConflict(dna.directives, left, right);
      const id = stableId("bank-conflict", pairKey);
      const diagnostic: CompatibilityDiagnostic = {
        id,
        code: "bank-conflict",
        severity: decision.resolution === "remove-lower-priority" ? "warning" : "error",
        message: `${leftEntry.displayName} conflicts with ${entries.get(right.entryId)?.displayName ?? right.entryId}.`,
        targets: [left.target, right.target],
        involvedEntryIds: [left.entryId, right.entryId],
        resolution: decision.resolution,
        autoRepairable: decision.loser !== null,
        requiresUserDecision: decision.resolution === "ask-user",
        explanation: decision.explanation,
      };
      diagnostics.push(diagnostic);

      if (decision.loser) {
        repairs.push(
          buildRemovalRepair(
            dna,
            decision.loser,
            id,
            `Removed ${decision.loser.label} ${decision.loser.entryId} because ${decision.explanation}`,
          ),
        );
      } else if (decision.resolution === "split-branch") {
        branches.push({
          id: stableId("branch", pairKey),
          diagnosticId: id,
          branchNames: [
            `Preserve-${safeName(leftEntry.displayName)}`,
            `Preserve-${safeName(entries.get(right.entryId)?.displayName ?? right.entryId)}`,
          ],
          preserveInFirst: [left.entryId],
          preserveInSecond: [right.entryId],
          explanation:
            "Both selections are valuable at the same lock and priority level, so separate branches retain intent without flattening either choice.",
        });
      }
    }
  }
}

function decideConflict(
  directives: readonly DnaDirective[],
  left: CompatibilitySelection,
  right: CompatibilitySelection,
): {
  loser: CompatibilitySelection | null;
  resolution: CompatibilityResolution;
  explanation: string;
} {
  const leftLock = lockRank(directives, left.target);
  const rightLock = lockRank(directives, right.target);
  if (leftLock !== rightLock) {
    const winner = leftLock > rightLock ? left : right;
    const loser = winner === left ? right : left;
    if (loser.centralGoal) {
      return {
        loser: null,
        resolution: "ask-user",
        explanation:
          "The stronger lock is preserved, but removing the conflicting selection would alter the central goal.",
      };
    }
    return {
      loser,
      resolution: "remove-lower-priority",
      explanation: `${lockLabel(winner)} is preserved before priority is considered.`,
    };
  }

  if (leftLock > 0 || left.priority === right.priority) {
    if (left.centralGoal || right.centralGoal) {
      return {
        loser: null,
        resolution: "ask-user",
        explanation:
          "Equally protected conflicting choices affect the central goal and require an explicit user decision.",
      };
    }
    return {
      loser: null,
      resolution: "split-branch",
      explanation:
        "Equally protected selections are retained as separate branch proposals.",
    };
  }

  const winner = left.priority > right.priority ? left : right;
  const loser = winner === left ? right : left;
  if (loser.centralGoal) {
    return {
      loser: null,
      resolution: "ask-user",
      explanation:
        "Automatic resolution would remove a central-goal selection.",
    };
  }
  return {
    loser,
    resolution: "remove-lower-priority",
    explanation: `The higher-priority ${winner.label} is preserved.`,
  };
}

function detectFootwear(
  dna: PromptDNA,
  entries: Map<string, NonNullable<CompatibilityOptions["bankEntries"]>[number]>,
  diagnostics: CompatibilityDiagnostic[],
  repairs: CompatibilityRepair[],
): void {
  for (const human of dna.humans) {
    if (!human.footwear) continue;
    const entry = entries.get(human.footwear.entryId);
    const searchable = entry
      ? [entry.name, entry.displayName, entry.description, entry.promptFragment, ...entry.shortTags, ...entry.aliases]
          .filter(Boolean)
          .join(" ")
      : "";
    if (!PROHIBITED_FOOTWEAR.test(searchable)) continue;
    const target: DnaAddress = { scope: "human", id: human.id, path: "/footwear" };
    const exact = lockRank(dna.directives, target) === 2;
    const id = stableId("prohibited-footwear", human.id);
    diagnostics.push({
      id,
      code: "prohibited-footwear",
      severity: "error",
      message: "The selected footwear violates the thin, low-profile sole policy.",
      targets: [target],
      involvedEntryIds: [human.footwear.entryId],
      resolution: exact ? "ask-user" : "replace-invalid",
      autoRepairable: !exact,
      requiresUserDecision: exact,
      explanation: exact
        ? "An exact lock protects an invalid footwear selection; changing it requires explicit user approval."
        : "Remove the invalid selection and replace it with a slim heel, flat, or low-profile sneaker.",
    });
    if (!exact) {
      repairs.push({
        id: stableId("repair-footwear", human.id),
        diagnosticId: id,
        target,
        operation: { op: "set", target, value: null },
        explanation:
          "Cleared prohibited footwear so an allowed thin-sole selection can be applied.",
      });
    }
  }
}

function detectAdultEditorial(
  dna: PromptDNA,
  diagnostics: CompatibilityDiagnostic[],
  repairs: CompatibilityRepair[],
): void {
  for (const human of dna.humans) {
    const invalid = human.wardrobe.garments.filter(
      (garment) => garment.editorialAdultOnly && human.adultStatus !== "adult-confirmed",
    );
    if (invalid.length === 0) continue;
    const target: DnaAddress = {
      scope: "human",
      id: human.id,
      path: "/wardrobe/garments",
    };
    const exact = lockRank(dna.directives, target) === 2;
    const id = stableId("adult-editorial", human.id);
    diagnostics.push({
      id,
      code: "adult-editorial-required",
      severity: "error",
      message:
        "Adult-editorial garments require a clearly adult-confirmed human subject.",
      targets: [target, { scope: "human", id: human.id, path: "/adultStatus" }],
      involvedEntryIds: invalid.map((garment) => garment.entryId),
      resolution: exact ? "ask-user" : "remove-lower-priority",
      autoRepairable: !exact,
      requiresUserDecision: exact,
      explanation: exact
        ? "The wardrobe is exactly locked, so adult status or wardrobe intent must be confirmed."
        : "Remove adult-editorial garments while preserving the subject identity.",
    });
    if (!exact) {
      const remaining = human.wardrobe.garments.filter(
        (garment) => !garment.editorialAdultOnly,
      );
      repairs.push({
        id: stableId("repair-adult-editorial", human.id),
        diagnosticId: id,
        target,
        operation: {
          op: "set",
          target,
          value: toJson(remaining),
        },
        explanation:
          "Removed adult-editorial garments because the subject is not adult-confirmed.",
      });
    }
  }
}

function detectSubjectSeparation(
  dna: PromptDNA,
  entries: Map<string, NonNullable<CompatibilityOptions["bankEntries"]>[number]>,
  diagnostics: CompatibilityDiagnostic[],
): void {
  for (const human of dna.humans) {
    const profile = human.identity.profileId
      ? entries.get(human.identity.profileId)
      : undefined;
    if (profile?.bank === "creature") {
      addProfileMismatch(diagnostics, "human", human.id, profile.id);
    }
  }
  for (const creature of dna.creatures) {
    const profile = creature.identity.profileId
      ? entries.get(creature.identity.profileId)
      : undefined;
    if (profile?.bank === "character") {
      addProfileMismatch(diagnostics, "creature", creature.id, profile.id);
    }
  }
  for (const reference of dna.references) {
    const hasHuman = reference.roles.some((role) => HUMAN_ROLES.has(role));
    const hasCreature = reference.roles.some((role) => CREATURE_ROLES.has(role));
    if (!hasHuman || !hasCreature) continue;
    const target: DnaAddress = { scope: "document", path: "/references" };
    diagnostics.push({
      id: stableId("reference-separation", reference.referenceId),
      code: "human-creature-reference-conflict",
      severity: "warning",
      message:
        "One reference is assigned both human identity and monster-design roles.",
      targets: [target],
      involvedEntryIds: [],
      resolution: "split-branch",
      autoRepairable: false,
      requiresUserDecision: false,
      explanation:
        "Keep human and creature extraction targets separate or split the interpretation into branches.",
    });
  }
}

function addProfileMismatch(
  diagnostics: CompatibilityDiagnostic[],
  scope: "human" | "creature",
  idValue: string,
  profileId: string,
): void {
  const target = {
    scope,
    id: idValue,
    path: "/identity/profileId",
  } as unknown as DnaAddress;
  diagnostics.push({
    id: stableId("profile-mismatch", `${scope}-${idValue}`),
    code: "human-creature-profile-mismatch",
    severity: "error",
    message: `${scope === "human" ? "Human" : "Creature"} identity points to the wrong bank type.`,
    targets: [target],
    involvedEntryIds: [profileId],
    resolution: "ask-user",
    autoRepairable: false,
    requiresUserDecision: true,
    explanation:
      "Changing subject identity would alter the central goal, so choose a matching profile explicitly.",
  });
}

function detectVehicleConsistency(
  dna: PromptDNA,
  entries: Map<string, NonNullable<CompatibilityOptions["bankEntries"]>[number]>,
  diagnostics: CompatibilityDiagnostic[],
  repairs: CompatibilityRepair[],
): void {
  for (const vehicle of dna.vehicles) {
    const base = vehicle.baseVehicle.bankEntryId
      ? entries.get(vehicle.baseVehicle.bankEntryId)
      : undefined;
    const data = base && "data" in base ? (base.data as Record<string, unknown>) : undefined;
    if (
      base?.bank === "vehicle" &&
      data?.kind === "base-vehicle" &&
      (normal(data.manufacturer) !== normal(vehicle.baseVehicle.manufacturer) ||
        normal(data.model) !== normal(vehicle.baseVehicle.model))
    ) {
      const target: DnaAddress = { scope: "vehicle", id: vehicle.id, path: "/baseVehicle" };
      diagnostics.push({
        id: stableId("vehicle-identity", vehicle.id),
        code: "vehicle-identity-mismatch",
        severity: "error",
        message: "Vehicle text identity does not match its selected base-vehicle record.",
        targets: [target],
        involvedEntryIds: [base.id],
        resolution: "ask-user",
        autoRepairable: false,
        requiresUserDecision: true,
        explanation:
          "The base vehicle is central intent; choose whether the bank record or typed manufacturer/model is authoritative.",
      });
    }

    const layers: Array<[string | null | undefined, string, DnaAddress]> = [
      [vehicle.wrap?.entryId, "wrap", { scope: "vehicle", id: vehicle.id, path: "/wrap" }],
      [vehicle.livery?.entryId, "livery", { scope: "vehicle", id: vehicle.id, path: "/livery" }],
      ...vehicle.decals.map(
        (decal) =>
          [
            decal.entryId,
            "decal",
            { scope: "vehicle", id: vehicle.id, path: "/decals" } as DnaAddress,
          ] as [string | null, string, DnaAddress],
      ),
    ];
    for (const [entryId, expectedBank, target] of layers) {
      if (!entryId) continue;
      const entry = entries.get(entryId);
      if (!entry || entry.bank === expectedBank) continue;
      const exact = lockRank(dna.directives, target) === 2;
      const id = stableId("vehicle-layer", `${vehicle.id}-${entryId}`);
      diagnostics.push({
        id,
        code: "vehicle-layer-mismatch",
        severity: "error",
        message: `${expectedBank} layer points to a ${entry.bank} bank entry.`,
        targets: [target],
        involvedEntryIds: [entryId],
        resolution: exact ? "ask-user" : "replace-invalid",
        autoRepairable: !exact,
        requiresUserDecision: exact,
        explanation: exact
          ? "An exact layer lock requires explicit correction."
          : "Clear only the mismatched customization layer and preserve all other vehicle properties.",
      });
      if (!exact) {
        repairs.push(buildNullRepair(target, id, `${expectedBank} layer`, vehicle, entryId));
      }
    }
  }
}

function detectCameraConflicts(
  dna: PromptDNA,
  diagnostics: CompatibilityDiagnostic[],
): void {
  const camera = [dna.camera?.description, dna.camera?.lens, dna.camera?.angle, ...(dna.camera?.details ?? [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const composition = [dna.composition?.description, dna.composition?.framing, ...(dna.composition?.details ?? [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const conflicts = [
    ["macro", "telephoto"],
    ["extreme close-up", "wide establishing"],
    ["top-down", "low-angle"],
    ["orthographic", "fisheye"],
  ] as const;
  for (const [first, second] of conflicts) {
    const all = `${camera} ${composition}`;
    if (!all.includes(first) || !all.includes(second)) continue;
    diagnostics.push({
      id: stableId("camera", `${first}-${second}`),
      code: "camera-conflict",
      severity: "warning",
      message: `Camera direction combines incompatible ${first} and ${second} instructions.`,
      targets: [
        { scope: "document", path: "/camera" },
        { scope: "document", path: "/composition" },
      ],
      involvedEntryIds: [],
      resolution: "split-branch",
      autoRepairable: false,
      requiresUserDecision: false,
      explanation:
        "Choose one camera hierarchy or preserve each valuable interpretation in its own branch.",
    });
  }
}

function detectStyleOverload(
  dna: PromptDNA,
  maximum: number,
  diagnostics: CompatibilityDiagnostic[],
  repairs: CompatibilityRepair[],
): void {
  const significant = dna.styles.filter((style) => style.strength >= 0.45);
  if (significant.length <= maximum) return;
  const target: DnaAddress = { scope: "document", path: "/styles" };
  const exact = lockRank(dna.directives, target) === 2;
  const sorted = [...significant].sort(
    (left, right) =>
      right.priority - left.priority ||
      right.strength - left.strength ||
      left.entryId.localeCompare(right.entryId),
  );
  const keep = new Set(sorted.slice(0, maximum).map((style) => style.entryId));
  const removed = significant.filter((style) => !keep.has(style.entryId));
  const id = stableId("style-overload", dna.id);
  diagnostics.push({
    id,
    code: "style-overload",
    severity: "warning",
    message: `${significant.length} strong styles compete for hierarchy; ${maximum} is the configured maximum.`,
    targets: [target],
    involvedEntryIds: significant.map((style) => style.entryId),
    resolution: exact ? "split-branch" : "remove-lower-priority",
    autoRepairable: !exact,
    requiresUserDecision: false,
    explanation: exact
      ? "The exact style lock is preserved; use branches to explore a clearer hierarchy."
      : "Keep the highest-priority strong styles and remove only lower-priority competitors.",
  });
  if (!exact) {
    const next = dna.styles.filter((style) => !removed.includes(style));
    repairs.push({
      id: stableId("repair-style-overload", dna.id),
      diagnosticId: id,
      target,
      operation: { op: "set", target, value: toJson(next) },
      explanation: `Preserved ${maximum} highest-priority strong styles and removed ${removed.length} lower-priority competitors.`,
    });
  }
}

function detectEnvironmentConflicts(
  dna: PromptDNA,
  diagnostics: CompatibilityDiagnostic[],
): void {
  const environment = [dna.environment?.description, ...(dna.environment?.details ?? [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const pairs = [
    ["sealed indoor studio", "heavy rain"],
    ["underwater", "open flame"],
    ["vacuum of space", "wind-swept"],
    ["bright midday", "midnight darkness"],
  ] as const;
  for (const [first, second] of pairs) {
    if (!environment.includes(first) || !environment.includes(second)) continue;
    diagnostics.push({
      id: stableId("environment", `${first}-${second}`),
      code: "environment-conflict",
      severity: "warning",
      message: `Environment combines incompatible ${first} and ${second} conditions.`,
      targets: [{ scope: "document", path: "/environment" }],
      involvedEntryIds: dna.environment?.entryId ? [dna.environment.entryId] : [],
      resolution: "split-branch",
      autoRepairable: false,
      requiresUserDecision: false,
      explanation:
        "Preserve both valuable conditions as separate branches or choose one coherent environment.",
    });
  }
}

function buildRemovalRepair(
  dna: PromptDNA,
  selection: CompatibilitySelection,
  diagnosticId: string,
  explanation: string,
): CompatibilityRepair {
  const current = readAddress(dna, selection.target).value;
  let value: JsonValue = null;
  if (Array.isArray(current)) {
    value = current.filter(
      (item) =>
        !(
          item &&
          typeof item === "object" &&
          "entryId" in item &&
          item.entryId === selection.entryId
        ) &&
        item !== selection.entryId,
    );
  }
  return {
    id: stableId("repair", `${diagnosticId}-${selection.entryId}`),
    diagnosticId,
    target: selection.target,
    operation: { op: "set", target: selection.target, value },
    explanation,
  };
}

function buildNullRepair(
  target: DnaAddress,
  diagnosticId: string,
  label: string,
  vehicle: PromptDNA["vehicles"][number],
  entryId: string,
): CompatibilityRepair {
  if (target.path === "/decals") {
    const remaining = vehicle.decals.filter((decal) => decal.entryId !== entryId);
    return {
      id: stableId("repair-layer", `${vehicle.id}-${entryId}`),
      diagnosticId,
      target,
      operation: { op: "set", target, value: toJson(remaining) },
      explanation: `Removed only the invalid ${label}; other vehicle layers remain unchanged.`,
    };
  }
  return {
    id: stableId("repair-layer", `${vehicle.id}-${entryId}`),
    diagnosticId,
    target,
    operation: { op: "set", target, value: null },
    explanation: `Cleared only the invalid ${label}; other vehicle layers remain unchanged.`,
  };
}

function lockRank(
  directives: readonly DnaDirective[],
  target: DnaAddress,
): 0 | 1 | 2 {
  let rank: 0 | 1 | 2 = 0;
  for (const directive of directives) {
    if (!addressesOverlap(directive.target, target)) continue;
    if (directive.lock === "exact") return 2;
    if (directive.lock === "approximate") rank = 1;
  }
  return rank;
}

function lockLabel(selection: CompatibilitySelection): string {
  return `${selection.label} lock`;
}

function stableId(prefix: string, value: string): string {
  return `${prefix}:${safeName(value).toLowerCase()}`;
}

function safeName(value: string): string {
  return value
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "selection";
}

function normal(value: unknown): string {
  return typeof value === "string"
    ? value.toLowerCase().replace(/[^a-z0-9]/g, "")
    : "";
}

function toJson(value: unknown): JsonValue {
  return structuredClone(value) as JsonValue;
}
