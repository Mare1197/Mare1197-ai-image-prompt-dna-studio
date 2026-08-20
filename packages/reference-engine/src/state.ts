import type { JsonValue, PromptVersionId, ReferenceId } from "../../shared-types/src";
import {
  mutatePromptDNA,
  validatePromptDNA,
  type DnaAddress,
  type PromptDNA,
  type PromptDNAReference,
} from "../../prompt-dna/src";
import type {
  ManagedReference,
  ReferenceAssetVersionId,
  ReferenceEngineIssue,
  ReferenceEngineState,
  ReferenceRegistration,
  ReferenceStateResult,
  ReferenceUpdate,
  ReferenceVersionLink,
} from "./types";

const REFERENCES_TARGET: DnaAddress = {
  scope: "document",
  path: "/references",
};

export function createReferenceEngineState(
  dna: PromptDNA,
  versionLinks: readonly ReferenceVersionLink[] = [],
): ReferenceEngineState {
  const validation = validatePromptDNA(dna);
  const errors = validation.issues.filter((issue) => issue.severity === "error");
  if (!validation.value || errors.length > 0) {
    throw new Error(
      `Cannot create reference state from invalid Prompt DNA: ${errors
        .map((issue) => issue.message)
        .join("; ")}`,
    );
  }
  validateVersionLinks(validation.value, versionLinks);
  return {
    dna: structuredClone(validation.value),
    versionLinks: versionLinks.map((link) => structuredClone(link)),
  };
}

export function registerReference(
  state: ReferenceEngineState,
  input: ReferenceRegistration,
  options: { now?: string } = {},
): ReferenceStateResult {
  if (state.dna.references.some((item) => item.referenceId === input.referenceId)) {
    return failure(
      state,
      issue(
        "duplicate-reference",
        "A reference with this ID is already active in the engine state.",
        input.referenceId,
      ),
    );
  }
  const sourceIssue = validateSource(
    input.referenceId,
    input.assetId,
    input.assetVersionId,
  );
  if (sourceIssue) return failure(state, sourceIssue);
  const roleIssue = validateRoles(input.referenceId, input.roles);
  if (roleIssue) return failure(state, roleIssue);

  const reference: PromptDNAReference = {
    referenceId: input.referenceId,
    roles: [...input.roles],
    priority: input.priority,
    weight: input.weight,
    crop: input.crop ? structuredClone(input.crop) : null,
    focusRegions: structuredClone(input.focusRegions),
    state: input.state,
    locked: input.locked,
    notes: input.notes,
    populatedTargets: structuredClone(input.populatedTargets ?? []),
  };
  const versionLink: ReferenceVersionLink = {
    referenceId: input.referenceId,
    assetId: input.assetId,
    assetVersionId: input.assetVersionId,
    promptVersionId:
      input.promptVersionId === undefined
        ? state.dna.activeVersionId
        : input.promptVersionId,
  };
  return replaceReferences(
    state,
    [...state.dna.references, reference],
    [...state.versionLinks, versionLink],
    options.now,
  );
}

export function updateReference(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
  update: ReferenceUpdate,
  options: { now?: string } = {},
): ReferenceStateResult {
  const current = state.dna.references.find(
    (reference) => reference.referenceId === referenceId,
  );
  if (!current) return missingReference(state, referenceId);
  if (current.locked) {
    return failure(
      state,
      issue(
        "locked-reference",
        "Unlock the reference before changing its roles or controls.",
        referenceId,
      ),
    );
  }
  if (update.roles) {
    const roleIssue = validateRoles(referenceId, update.roles);
    if (roleIssue) return failure(state, roleIssue);
  }
  const references = state.dna.references.map((reference) =>
    reference.referenceId === referenceId
      ? {
          ...reference,
          ...structuredClone(update),
          referenceId: reference.referenceId,
          locked: reference.locked,
          populatedTargets: reference.populatedTargets,
        }
      : reference,
  );
  return replaceReferences(
    state,
    references,
    state.versionLinks,
    options.now,
  );
}

export function unlockReference(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
  options: { now?: string } = {},
): ReferenceStateResult {
  return setReferenceLock(state, referenceId, false, options);
}

export function setReferenceLock(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
  locked: boolean,
  options: { now?: string } = {},
): ReferenceStateResult {
  const current = state.dna.references.find(
    (reference) => reference.referenceId === referenceId,
  );
  if (!current) return missingReference(state, referenceId);
  if (current.locked === locked) {
    return {
      applied: true,
      state,
      issues: [],
    };
  }
  const references = state.dna.references.map((reference) =>
    reference.referenceId === referenceId
      ? { ...reference, locked }
      : reference,
  );
  return replaceReferences(
    state,
    references,
    state.versionLinks,
    options.now,
  );
}

export function removeReference(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
  options: { now?: string } = {},
): ReferenceStateResult {
  const current = state.dna.references.find(
    (reference) => reference.referenceId === referenceId,
  );
  if (!current) return missingReference(state, referenceId);
  if (current.locked) {
    return failure(
      state,
      issue(
        "locked-reference",
        "Unlock the reference before removing it.",
        referenceId,
      ),
    );
  }
  return replaceReferences(
    state,
    state.dna.references.filter(
      (reference) => reference.referenceId !== referenceId,
    ),
    state.versionLinks.filter((link) => link.referenceId !== referenceId),
    options.now,
  );
}

export function replaceReferenceSourceVersion(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
  input: {
    assetId: string;
    assetVersionId: ReferenceAssetVersionId;
    promptVersionId?: PromptVersionId | null;
    now?: string;
  },
): ReferenceStateResult {
  const current = state.dna.references.find(
    (reference) => reference.referenceId === referenceId,
  );
  if (!current) return missingReference(state, referenceId);
  if (current.locked) {
    return failure(
      state,
      issue(
        "locked-reference",
        "Unlock the reference before replacing its source version.",
        referenceId,
      ),
    );
  }
  const sourceIssue = validateSource(
    referenceId,
    input.assetId,
    input.assetVersionId,
  );
  if (sourceIssue) return failure(state, sourceIssue);
  const references = state.dna.references.map((reference) =>
    reference.referenceId === referenceId
      ? { ...reference, populatedTargets: [] }
      : reference,
  );
  const links = state.versionLinks.map((link) =>
    link.referenceId === referenceId
      ? {
          referenceId,
          assetId: input.assetId,
          assetVersionId: input.assetVersionId,
          promptVersionId:
            input.promptVersionId === undefined
              ? link.promptVersionId
              : input.promptVersionId,
        }
      : link,
  );
  return replaceReferences(state, references, links, input.now);
}

export function linkReferencesToPromptVersion(
  state: ReferenceEngineState,
  promptVersionId: PromptVersionId,
  referenceIds: readonly ReferenceId[] = state.dna.references.map(
    (reference) => reference.referenceId,
  ),
): ReferenceStateResult {
  const requested = new Set(referenceIds);
  for (const referenceId of requested) {
    if (!state.dna.references.some((item) => item.referenceId === referenceId)) {
      return missingReference(state, referenceId);
    }
  }
  return {
    applied: true,
    state: {
      dna: state.dna,
      versionLinks: state.versionLinks.map((link) =>
        requested.has(link.referenceId)
          ? { ...link, promptVersionId }
          : { ...link },
      ),
    },
    issues: [],
  };
}

export function listActiveReferences(
  state: ReferenceEngineState,
): ManagedReference[] {
  const links = new Map(
    state.versionLinks.map((link) => [link.referenceId, link]),
  );
  return state.dna.references
    .filter((reference) => reference.state === "include")
    .map((reference) => ({
      reference: structuredClone(reference),
      versionLink: structuredClone(links.get(reference.referenceId)!),
    }))
    .sort(
      (left, right) =>
        right.reference.priority - left.reference.priority ||
        right.reference.weight - left.reference.weight ||
        left.reference.referenceId.localeCompare(
          right.reference.referenceId,
        ),
    );
}

export function analyzeReferenceConfiguration(
  state: ReferenceEngineState,
): ReferenceEngineIssue[] {
  const issues: ReferenceEngineIssue[] = [];
  const humanRoles = new Set([
    "characterIdentity",
    "face",
    "body",
    "wardrobe",
    "lingerie",
    "footwear",
  ]);
  const creatureRoles = new Set(["monsterDesign", "monsterSurface"]);
  for (const reference of state.dna.references) {
    if (
      reference.roles.some((role) => humanRoles.has(role)) &&
      reference.roles.some((role) => creatureRoles.has(role))
    ) {
      issues.push({
        ...issue(
          "human-creature-role-conflict",
          "Keep human identity and monster extraction roles on separate reference interpretations.",
          reference.referenceId,
        ),
        severity: "warning",
      });
    }
    if (reference.locked && reference.state === "ignore") {
      issues.push({
        ...issue(
          "locked-ignored-reference",
          "This reference is locked but ignored; unlock it before changing its participation.",
          reference.referenceId,
        ),
        severity: "warning",
      });
    }
    if (
      reference.crop &&
      reference.focusRegions.some(
        (focus) => !rectContains(reference.crop!, focus),
      )
    ) {
      issues.push({
        ...issue(
          "focus-outside-crop",
          "A focus region falls outside the selected crop and will not be visible after cropping.",
          reference.referenceId,
        ),
        severity: "warning",
      });
    }
  }
  return issues;
}

function replaceReferences(
  state: ReferenceEngineState,
  references: readonly PromptDNAReference[],
  versionLinks: readonly ReferenceVersionLink[],
  now?: string,
): ReferenceStateResult {
  const mutation = mutatePromptDNA(
    state.dna,
    [
      {
        op: "set",
        target: REFERENCES_TARGET,
        value: structuredClone(references) as unknown as JsonValue,
      },
    ],
    { allowedTargets: [REFERENCES_TARGET], now },
  );
  if (!mutation.applied) {
    return {
      applied: false,
      state,
      issues: mutation.issues.map((item) => ({
        code: item.code,
        severity: item.severity,
        message: item.message,
        referenceId: null,
        target: typeof item.path === "object" ? item.path : null,
        proposalIds: [],
      })),
    };
  }
  try {
    validateVersionLinks(mutation.dna, versionLinks);
  } catch (error) {
    return failure(
      state,
      issue(
        "invalid-version-link",
        error instanceof Error ? error.message : "Invalid version link.",
      ),
    );
  }
  return {
    applied: true,
    state: {
      dna: mutation.dna,
      versionLinks: versionLinks.map((link) => structuredClone(link)),
    },
    issues: [],
  };
}

function validateVersionLinks(
  dna: PromptDNA,
  links: readonly ReferenceVersionLink[],
): void {
  const referenceIds = new Set(
    dna.references.map((reference) => reference.referenceId),
  );
  const seen = new Set<ReferenceId>();
  for (const link of links) {
    if (seen.has(link.referenceId)) {
      throw new Error(`Duplicate version link for ${link.referenceId}`);
    }
    seen.add(link.referenceId);
    if (!referenceIds.has(link.referenceId)) {
      throw new Error(`Version link targets missing reference ${link.referenceId}`);
    }
    const sourceIssue = validateSource(
      link.referenceId,
      link.assetId,
      link.assetVersionId,
    );
    if (sourceIssue) throw new Error(sourceIssue.message);
  }
  for (const referenceId of referenceIds) {
    if (!seen.has(referenceId)) {
      throw new Error(`Missing version link for reference ${referenceId}`);
    }
  }
}

function validateSource(
  referenceId: ReferenceId,
  assetId: string,
  assetVersionId: ReferenceAssetVersionId,
): ReferenceEngineIssue | null {
  if (assetId.trim().length === 0 || assetVersionId.trim().length === 0) {
    return issue(
      "invalid-reference-source",
      "Reference asset and immutable asset-version IDs are required.",
      referenceId,
    );
  }
  return null;
}

function validateRoles(
  referenceId: ReferenceId,
  roles: readonly string[],
): ReferenceEngineIssue | null {
  if (roles.length === 0) {
    return issue(
      "reference-role-required",
      "Every reference requires at least one role.",
      referenceId,
    );
  }
  if (new Set(roles).size !== roles.length) {
    return issue(
      "duplicate-reference-role",
      "A reference cannot repeat the same role.",
      referenceId,
    );
  }
  return null;
}

function missingReference(
  state: ReferenceEngineState,
  referenceId: ReferenceId,
): ReferenceStateResult {
  return failure(
    state,
    issue(
      "missing-reference",
      "The requested reference does not exist.",
      referenceId,
    ),
  );
}

function failure(
  state: ReferenceEngineState,
  value: ReferenceEngineIssue,
): ReferenceStateResult {
  return { applied: false, state, issues: [value] };
}

function issue(
  code: string,
  message: string,
  referenceId: ReferenceId | null = null,
  target: DnaAddress | null = null,
): ReferenceEngineIssue {
  return {
    code,
    severity: "error",
    message,
    referenceId,
    target,
    proposalIds: [],
  };
}

function rectContains(
  outer: { x: number; y: number; width: number; height: number },
  inner: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}
