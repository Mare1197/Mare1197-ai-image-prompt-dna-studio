import type {
  AuditRecord,
  StudioStorage,
  WorkflowRecord,
} from "../../../database";
import type { JsonValue } from "../../shared-types/src";
import type { PromptDNADiffEntry } from "../../prompt-dna/src";
import { workflowDefinitionSchema, workflowStateSchema } from "./schema";
import type {
  WorkflowApproval,
  WorkflowDefinition,
  WorkflowRestorePoint,
  WorkflowSnapshot,
  WorkflowState,
} from "./types";

export class WorkflowService {
  constructor(private readonly storage: StudioStorage) {}

  async create(
    definition: WorkflowDefinition,
    now = new Date().toISOString(),
  ): Promise<WorkflowState> {
    const parsed = workflowDefinitionSchema.parse(definition);
    if (await this.storage.workflows.get(parsed.id)) {
      throw new Error(`Workflow ${parsed.id} already exists`);
    }
    const state: WorkflowState = {
      definition: parsed,
      status: "idle",
      currentNodeIndex: 0,
      approvals: [],
      revision: 1,
      past: [],
      future: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.commit(null, state, "workflow.created", {}, now);
    return state;
  }

  async get(id: string): Promise<WorkflowState> {
    const record = await this.storage.workflows.get(id);
    if (!record) throw new Error(`Workflow ${id} does not exist`);
    return workflowStateSchema.parse(record.data) as unknown as WorkflowState;
  }

  async list(): Promise<WorkflowState[]> {
    const records = await this.storage.workflows.list();
    return records
      .map(
        (record) =>
          workflowStateSchema.parse(record.data) as unknown as WorkflowState,
      )
      .sort(
        (left, right) =>
          right.updatedAt.localeCompare(left.updatedAt) ||
          left.definition.name.localeCompare(right.definition.name),
      );
  }

  async edit(
    id: string,
    definition: WorkflowDefinition,
    now = new Date().toISOString(),
  ): Promise<WorkflowState> {
    const current = await this.get(id);
    if (!["idle", "paused"].includes(current.status)) {
      throw new Error("Workflow can be edited only while idle or paused");
    }
    if (definition.id !== id) throw new Error("Workflow ID cannot change");
    const parsed = workflowDefinitionSchema.parse({
      ...definition,
      version: current.definition.version + 1,
    });
    return this.update(
      current,
      {
        ...snapshot(current),
        definition: parsed,
      },
      "workflow.edited",
      { version: parsed.version },
      now,
      true,
    );
  }

  async start(
    id: string,
    now = new Date().toISOString(),
  ): Promise<WorkflowState> {
    const current = await this.get(id);
    if (!["idle", "completed"].includes(current.status)) {
      throw new Error("Workflow is already active");
    }
    return this.update(
      current,
      {
        ...snapshot(current),
        status: "running",
        currentNodeIndex: 0,
        approvals: current.status === "completed" ? [] : current.approvals,
      },
      "workflow.started",
      {},
      now,
      true,
    );
  }

  async pause(id: string, now = new Date().toISOString()) {
    const current = await this.get(id);
    if (current.status !== "running") throw new Error("Only a running workflow can pause");
    return this.update(
      current,
      { ...snapshot(current), status: "paused" },
      "workflow.paused",
      {},
      now,
      true,
    );
  }

  async resume(id: string, now = new Date().toISOString()) {
    const current = await this.get(id);
    if (current.status !== "paused") throw new Error("Only a paused workflow can resume");
    return this.update(
      current,
      { ...snapshot(current), status: "running" },
      "workflow.resumed",
      {},
      now,
      true,
    );
  }

  async advance(
    id: string,
    now = new Date().toISOString(),
  ): Promise<WorkflowState> {
    const current = await this.get(id);
    if (current.status !== "running") throw new Error("Workflow is not running");
    const enabled = current.definition.nodes.filter((node) => node.enabled);
    const node = enabled[current.currentNodeIndex];
    if (!node) {
      return this.update(
        current,
        { ...snapshot(current), status: "completed" },
        "workflow.completed",
        {},
        now,
        true,
      );
    }
    if (node.kind === "generate") {
      const approved = current.approvals.some(
        (approval) =>
          approval.kind === "generation" &&
          approval.nodeId === node.id &&
          approval.status === "approved",
      );
      if (!approved) {
        const existing = current.approvals.find(
          (approval) =>
            approval.kind === "generation" &&
            approval.nodeId === node.id &&
            approval.status === "pending",
        );
        const approvals = existing
          ? current.approvals
          : [
              ...current.approvals,
              approval(
                `${id}:generation:${current.revision + 1}`,
                "generation",
                node.id,
                "Approve the explicit generation action",
                [],
                null,
                null,
                now,
              ),
            ];
        return this.update(
          current,
          { ...snapshot(current), approvals, status: "awaiting-approval" },
          "approval.requested",
          { nodeId: node.id },
          now,
          true,
        );
      }
    }
    const nextIndex = current.currentNodeIndex + 1;
    return this.update(
      current,
      {
        ...snapshot(current),
        currentNodeIndex: nextIndex,
        status: nextIndex >= enabled.length ? "completed" : "running",
      },
      "workflow.advanced",
      { nodeId: node.id },
      now,
      true,
    );
  }

  async queueProposal(
    id: string,
    input: {
      approvalId: string;
      summary: string;
      dnaDiff: PromptDNADiffEntry[];
      promptBefore: string | null;
      promptAfter: string | null;
    },
    now = new Date().toISOString(),
  ) {
    const current = await this.get(id);
    if (current.approvals.some((item) => item.id === input.approvalId)) {
      throw new Error(`Approval ${input.approvalId} already exists`);
    }
    const item = approval(
      input.approvalId,
      "proposal",
      null,
      input.summary,
      input.dnaDiff,
      input.promptBefore,
      input.promptAfter,
      now,
    );
    return this.update(
      current,
      {
        ...snapshot(current),
        approvals: [...current.approvals, item],
        status: "awaiting-approval",
      },
      "approval.requested",
      { approvalId: item.id, kind: "proposal" },
      now,
      true,
    );
  }

  async resolveApproval(
    id: string,
    approvalId: string,
    decision: "approved" | "rejected",
    now = new Date().toISOString(),
  ) {
    const current = await this.get(id);
    const selected = current.approvals.find((item) => item.id === approvalId);
    if (!selected || selected.status !== "pending") {
      throw new Error(`Pending approval ${approvalId} does not exist`);
    }
    const approvals = current.approvals.map((item) =>
      item.id === approvalId
        ? { ...item, status: decision, resolvedAt: now }
        : item,
    ) as WorkflowApproval[];
    const hasPendingApprovals = approvals.some(
      (approval) => approval.status === "pending",
    );
    const status =
      decision === "rejected"
        ? "paused"
        : hasPendingApprovals
          ? "awaiting-approval"
          : selected.kind === "generation"
            ? "running"
            : current.status === "awaiting-approval"
              ? "paused"
              : current.status;
    return this.update(
      current,
      { ...snapshot(current), approvals, status },
      `approval.${decision}`,
      { approvalId },
      now,
      true,
    );
  }

  async undo(id: string, now = new Date().toISOString()) {
    const current = await this.get(id);
    const previous = current.past.at(-1);
    if (!previous) throw new Error("Nothing to undo");
    const next: WorkflowState = {
      ...previous,
      revision: current.revision + 1,
      past: current.past.slice(0, -1),
      future: [snapshot(current), ...current.future],
      createdAt: current.createdAt,
      updatedAt: now,
    };
    await this.commit(current, next, "workflow.undo", {}, now);
    return next;
  }

  async redo(id: string, now = new Date().toISOString()) {
    const current = await this.get(id);
    const future = current.future[0];
    if (!future) throw new Error("Nothing to redo");
    const next: WorkflowState = {
      ...future,
      revision: current.revision + 1,
      past: [...current.past, snapshot(current)],
      future: current.future.slice(1),
      createdAt: current.createdAt,
      updatedAt: now,
    };
    await this.commit(current, next, "workflow.redo", {}, now);
    return next;
  }

  async listRestorePoints(id: string): Promise<WorkflowRestorePoint[]> {
    const current = await this.get(id);
    return current.past.map((candidate, historyIndex) => ({
      id: restorePointId(id, current.revision, historyIndex),
      workflowId: id,
      sourceRevision: current.revision,
      historyIndex,
      definitionName: candidate.definition.name,
      definitionVersion: candidate.definition.version,
      status: candidate.status,
      currentNodeIndex: candidate.currentNodeIndex,
      approvalCount: candidate.approvals.length,
    }));
  }

  async restoreSnapshot(
    id: string,
    restorePointIdValue: string,
    now = new Date().toISOString(),
  ): Promise<WorkflowState> {
    const current = await this.get(id);
    const parsed = parseRestorePointId(restorePointIdValue);
    if (!parsed || parsed.workflowId !== id) {
      throw new Error("Restore point does not belong to this workflow");
    }
    if (parsed.sourceRevision !== current.revision) {
      throw new Error("Restore point is stale; refresh workflow history");
    }
    const selected = current.past[parsed.historyIndex];
    if (!selected) {
      throw new Error("Restore point no longer exists");
    }
    return this.update(
      current,
      structuredClone(selected),
      "workflow.restored",
      {
        restorePointId: restorePointIdValue,
        fromRevision: current.revision,
        restoredDefinitionVersion: selected.definition.version,
      },
      now,
      true,
    );
  }

  async audit(id: string) {
    return (await this.storage.audit.list({ includeArchived: true }))
      .filter((record) => record.targetKind === "workflow" && record.targetId === id)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  private async update(
    current: WorkflowState,
    nextSnapshot: WorkflowSnapshot,
    action: string,
    details: Record<string, unknown>,
    now: string,
    recordUndo: boolean,
  ): Promise<WorkflowState> {
    const next: WorkflowState = {
      ...nextSnapshot,
      revision: current.revision + 1,
      past: recordUndo ? [...current.past, snapshot(current)] : current.past,
      future: recordUndo ? [] : current.future,
      createdAt: current.createdAt,
      updatedAt: now,
    };
    workflowStateSchema.parse(next);
    await this.commit(current, next, action, details, now);
    return next;
  }

  private async commit(
    current: WorkflowState | null,
    next: WorkflowState,
    action: string,
    details: Record<string, unknown>,
    now: string,
  ): Promise<void> {
    const workflow: WorkflowRecord = {
      id: next.definition.id,
      kind: "workflow",
      name: next.definition.name,
      data: next as unknown as JsonValue,
      revision: next.revision,
      createdAt: next.createdAt,
      updatedAt: next.updatedAt,
      archivedAt: null,
    };
    const audit: AuditRecord = {
      id: `audit:${next.definition.id}:${next.revision}:${action}`,
      kind: "audit",
      action,
      actorId: "local-user",
      targetKind: "workflow",
      targetId: next.definition.id,
      details: details as JsonValue,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };
    await this.storage.transaction(async (transaction) => {
      await transaction.workflows.save(
        workflow,
        current ? { expectedRevision: current.revision } : undefined,
      );
      await transaction.audit.save(audit);
    });
  }
}

function restorePointId(
  workflowId: string,
  sourceRevision: number,
  historyIndex: number,
): string {
  return `${encodeURIComponent(workflowId)}:snapshot:${sourceRevision}:${historyIndex}`;
}

function parseRestorePointId(value: string): {
  workflowId: string;
  sourceRevision: number;
  historyIndex: number;
} | null {
  const match = /^(.*):snapshot:(\d+):(\d+)$/.exec(value);
  if (!match) return null;
  const sourceRevision = Number(match[2]);
  const historyIndex = Number(match[3]);
  if (
    !Number.isSafeInteger(sourceRevision) ||
    !Number.isSafeInteger(historyIndex)
  ) {
    return null;
  }
  try {
    return {
      workflowId: decodeURIComponent(match[1]),
      sourceRevision,
      historyIndex,
    };
  } catch {
    return null;
  }
}

function snapshot(state: WorkflowState): WorkflowSnapshot {
  return structuredClone({
    definition: state.definition,
    status: state.status,
    currentNodeIndex: state.currentNodeIndex,
    approvals: state.approvals,
  });
}

function approval(
  id: string,
  kind: WorkflowApproval["kind"],
  nodeId: string | null,
  summary: string,
  dnaDiff: PromptDNADiffEntry[],
  promptBefore: string | null,
  promptAfter: string | null,
  now: string,
): WorkflowApproval {
  return {
    id,
    kind,
    nodeId,
    status: "pending",
    summary,
    dnaDiff: structuredClone(dnaDiff),
    promptBefore,
    promptAfter,
    requestedAt: now,
    resolvedAt: null,
  };
}
