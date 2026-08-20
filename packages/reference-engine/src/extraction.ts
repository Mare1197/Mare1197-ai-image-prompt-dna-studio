import type { JsonValue, ReferenceId } from "../../shared-types/src";
import {
  addressContains,
  addressKey,
  addressesOverlap,
  mutatePromptDNA,
  readAddress,
  type DnaAddress,
  type DnaPatchOperation,
} from "../../prompt-dna/src";
import { referenceRoleAllowsTarget } from "./roles";
import { analyzeReferenceConfiguration } from "./state";
import type {
  ReferenceEngineIssue,
  ReferenceEngineState,
  ReferenceExtractionApplyOptions,
  ReferenceExtractionApplyResult,
  ReferenceExtractionCandidate,
  ReferenceExtractionProposal,
  ReferenceExtractionReport,
} from "./types";

const REFERENCES_TARGET: DnaAddress = {
  scope: "document",
  path: "/references",
};

export function proposeReferenceExtractions(
  state: ReferenceEngineState,
  candidates: readonly ReferenceExtractionCandidate[],
  options: { allowedTargets: readonly DnaAddress[] },
): ReferenceExtractionReport {
  const warnings = analyzeReferenceConfiguration(state);
  const proposalIssues = new Map<string, ReferenceEngineIssue[]>();
  const seenIds = new Set<string>();

  for (const candidate of candidates) {
    const issues: ReferenceEngineIssue[] = [];
    if (seenIds.has(candidate.id)) {
      issues.push(
        extractionIssue(
          "duplicate-extraction-proposal",
          "Extraction proposal IDs must be unique.",
          candidate,
          true,
        ),
      );
    }
    seenIds.add(candidate.id);
    const reference = state.dna.references.find(
      (item) => item.referenceId === candidate.referenceId,
    );
    const link = state.versionLinks.find(
      (item) => item.referenceId === candidate.referenceId,
    );
    if (!reference || !link) {
      issues.push(
        extractionIssue(
          "missing-reference",
          "The extraction proposal references an unavailable reference.",
          candidate,
          true,
        ),
      );
    } else {
      if (reference.state === "ignore") {
        issues.push(
          extractionIssue(
            "ignored-reference",
            "Ignored references cannot populate Prompt DNA.",
            candidate,
            true,
          ),
        );
      }
      if (link.assetVersionId !== candidate.assetVersionId) {
        issues.push(
          extractionIssue(
            "stale-reference-version",
            "The proposal was produced from a different reference asset version.",
            candidate,
            true,
          ),
        );
      }
      if (!reference.roles.includes(candidate.role)) {
        issues.push(
          extractionIssue(
            "unassigned-reference-role",
            "The proposal role is not assigned to this reference.",
            candidate,
            true,
          ),
        );
      }
      if (!referenceRoleAllowsTarget(candidate.role, candidate.target)) {
        issues.push(
          extractionIssue(
            "role-target-mismatch",
            "This reference role cannot populate the proposed Prompt DNA target.",
            candidate,
            true,
          ),
        );
      }
    }
    if (
      !Number.isFinite(candidate.confidence) ||
      candidate.confidence < 0 ||
      candidate.confidence > 1
    ) {
      issues.push(
        extractionIssue(
          "invalid-extraction-confidence",
          "Extraction confidence must be between 0 and 1.",
          candidate,
          true,
        ),
      );
    }
    if (
      !options.allowedTargets.some((allowed) =>
        addressContains(allowed, candidate.target),
      )
    ) {
      issues.push(
        extractionIssue(
          "change-only-scope-violation",
          "The proposal falls outside the explicitly approved extraction scope.",
          candidate,
          true,
        ),
      );
    }
    if (!readAddress(state.dna, candidate.target).found) {
      issues.push(
        extractionIssue(
          "unresolved-extraction-target",
          "The proposal targets a missing Prompt DNA field or subject.",
          candidate,
          true,
        ),
      );
    }
    const locks = state.dna.directives.filter((directive) =>
      addressesOverlap(directive.target, candidate.target),
    );
    if (locks.some((directive) => directive.lock === "exact")) {
      issues.push(
        extractionIssue(
          "exact-lock-blocked-extraction",
          "An exact Prompt DNA lock prevents this extraction.",
          candidate,
          true,
        ),
      );
    } else if (locks.some((directive) => directive.lock === "approximate")) {
      issues.push(
        extractionIssue(
          "approximate-lock-warning",
          "This extraction changes an approximately locked field and requires review.",
          candidate,
          false,
        ),
      );
    }
    const existingOwners = state.dna.references.filter(
      (item) =>
        item.referenceId !== candidate.referenceId &&
        item.populatedTargets.some((target) =>
          addressesOverlap(target, candidate.target),
        ),
    );
    if (existingOwners.length > 0) {
      issues.push({
        ...extractionIssue(
          "target-already-populated",
          "Another reference already populated an overlapping target.",
          candidate,
          false,
        ),
        message: `References ${existingOwners
          .map((item) => item.referenceId)
          .join(", ")} already populated an overlapping target.`,
      });
    }
    proposalIssues.set(candidate.id, issues);
    warnings.push(...issues);
  }

  for (let leftIndex = 0; leftIndex < candidates.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < candidates.length;
      rightIndex += 1
    ) {
      const left = candidates[leftIndex];
      const right = candidates[rightIndex];
      if (
        !addressesOverlap(left.target, right.target) ||
        sameValue(left.value, right.value)
      ) {
        continue;
      }
      const conflict: ReferenceEngineIssue = {
        code: "competing-extraction-proposals",
        severity: "warning",
        message:
          "References propose different values for overlapping Prompt DNA targets; select one interpretation or branch.",
        referenceId: null,
        target: left.target,
        proposalIds: [left.id, right.id],
      };
      warnings.push(conflict);
      proposalIssues.get(left.id)?.push(conflict);
      proposalIssues.get(right.id)?.push(conflict);
    }
  }

  const proposals: ReferenceExtractionProposal[] = candidates.map(
    (candidate) => {
      const issues = proposalIssues.get(candidate.id) ?? [];
      const blocked = issues.some(
        (item) => item.severity === "error",
      );
      return {
        ...structuredClone(candidate),
        status: blocked
          ? "blocked"
          : issues.length > 0
            ? "warning"
            : "ready",
        issueCodes: [...new Set(issues.map((item) => item.code))],
      };
    },
  );

  return {
    dnaId: state.dna.id,
    dnaUpdatedAt: state.dna.updatedAt,
    allowedTargets: options.allowedTargets.map((target) =>
      structuredClone(target),
    ),
    proposals,
    warnings: dedupeIssues(warnings),
  };
}

export function applyReferenceExtractions(
  state: ReferenceEngineState,
  report: ReferenceExtractionReport,
  selectedProposalIds: readonly string[],
  options: ReferenceExtractionApplyOptions = {},
): ReferenceExtractionApplyResult {
  const selectedIds = [...new Set(selectedProposalIds)];
  if (
    report.dnaId !== state.dna.id ||
    report.dnaUpdatedAt !== state.dna.updatedAt
  ) {
    return applyFailure(
      state,
      selectedIds,
      basicIssue(
        "stale-extraction-report",
        "Prompt DNA changed after this extraction report was created.",
      ),
    );
  }
  if (selectedIds.length === 0) {
    return applyFailure(
      state,
      selectedIds,
      basicIssue(
        "extraction-selection-required",
        "Select at least one extraction proposal to apply.",
      ),
    );
  }
  const selected: ReferenceExtractionProposal[] = [];
  for (const id of selectedIds) {
    const proposal = report.proposals.find((item) => item.id === id);
    if (!proposal) {
      return applyFailure(
        state,
        selectedIds,
        basicIssue(
          "missing-extraction-proposal",
          `Extraction proposal ${id} is not present in this report.`,
          [id],
        ),
      );
    }
    if (proposal.status === "blocked") {
      return applyFailure(
        state,
        selectedIds,
        basicIssue(
          "blocked-extraction-proposal",
          `Extraction proposal ${id} has blocking safety issues.`,
          [id],
          proposal.referenceId,
          proposal.target,
        ),
      );
    }
    selected.push(proposal);
  }
  for (let leftIndex = 0; leftIndex < selected.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < selected.length;
      rightIndex += 1
    ) {
      const left = selected[leftIndex];
      const right = selected[rightIndex];
      if (
        addressesOverlap(left.target, right.target) &&
        (addressKey(left.target) !== addressKey(right.target) ||
          !sameValue(left.value, right.value))
      ) {
        return applyFailure(
          state,
          selectedIds,
          basicIssue(
            "conflicting-selected-extractions",
            "Selected proposals overlap with incompatible values; apply one or create separate branches.",
            [left.id, right.id],
          ),
        );
      }
    }
  }

  const operations: DnaPatchOperation[] = [];
  const operationKeys = new Set<string>();
  for (const proposal of selected) {
    const key = `${addressKey(proposal.target)}:${JSON.stringify(proposal.value)}`;
    if (operationKeys.has(key)) continue;
    operationKeys.add(key);
    operations.push({
      op: "set",
      target: proposal.target,
      value: structuredClone(proposal.value),
    });
  }
  const references = structuredClone(state.dna.references);
  let referencesChanged = false;
  for (const proposal of selected) {
    const reference = references.find(
      (item) => item.referenceId === proposal.referenceId,
    );
    if (!reference) {
      return applyFailure(
        state,
        selectedIds,
        basicIssue(
          "missing-reference",
          "A selected proposal references an unavailable reference.",
          [proposal.id],
          proposal.referenceId,
          proposal.target,
        ),
      );
    }
    if (
      !reference.populatedTargets.some(
        (target) => addressKey(target) === addressKey(proposal.target),
      )
    ) {
      reference.populatedTargets.push(structuredClone(proposal.target));
      referencesChanged = true;
    }
  }
  if (referencesChanged) {
    operations.push({
      op: "set",
      target: REFERENCES_TARGET,
      value: references as unknown as JsonValue,
    });
  }
  const mutation = mutatePromptDNA(state.dna, operations, {
    allowedTargets: [...report.allowedTargets, REFERENCES_TARGET],
    now: options.now,
  });
  if (!mutation.applied) {
    return {
      applied: false,
      state,
      selectedProposalIds: selectedIds,
      changes: [],
      issues: mutation.issues.map((item) => ({
        code: item.code,
        severity: item.severity,
        message: item.message,
        referenceId: null,
        target: typeof item.path === "object" ? item.path : null,
        proposalIds: selectedIds,
      })),
    };
  }
  return {
    applied: true,
    state: {
      dna: mutation.dna,
      versionLinks: structuredClone(state.versionLinks),
    },
    selectedProposalIds: selectedIds,
    changes: mutation.changes,
    issues: report.warnings.filter(
      (warning) =>
        warning.proposalIds.length === 0 ||
        warning.proposalIds.some((id) => selectedIds.includes(id)),
    ),
  };
}

function extractionIssue(
  code: string,
  message: string,
  candidate: ReferenceExtractionCandidate,
  blocking: boolean,
): ReferenceEngineIssue {
  return {
    code,
    severity: blocking ? "error" : "warning",
    message,
    referenceId: candidate.referenceId,
    target: candidate.target,
    proposalIds: [candidate.id],
  };
}

function basicIssue(
  code: string,
  message: string,
  proposalIds: string[] = [],
  referenceId: ReferenceId | null = null,
  target: DnaAddress | null = null,
): ReferenceEngineIssue {
  return {
    code,
    severity: "error",
    message,
    referenceId,
    target,
    proposalIds,
  };
}

function applyFailure(
  state: ReferenceEngineState,
  selectedProposalIds: string[],
  value: ReferenceEngineIssue,
): ReferenceExtractionApplyResult {
  return {
    applied: false,
    state,
    selectedProposalIds,
    changes: [],
    issues: [value],
  };
}

function dedupeIssues(
  issues: readonly ReferenceEngineIssue[],
): ReferenceEngineIssue[] {
  const seen = new Set<string>();
  return issues.filter((item) => {
    const key = [
      item.code,
      item.referenceId ?? "",
      item.target ? addressKey(item.target) : "",
      ...item.proposalIds,
    ].join("::");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameValue(left: JsonValue, right: JsonValue): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
