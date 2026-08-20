import {
  IndexedDbStudioStorage,
  type AuditRecord,
  type StudioStorage,
} from "@studio/database";
import {
  WorkflowService,
  type WorkflowDefinition,
  type WorkflowRestorePoint,
  type WorkflowState,
} from "@studio/workflow-engine";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";

export interface WorkflowEditInput {
  name: string;
  referencesEnabled: boolean;
  contextStyleEnabled: boolean;
}

export interface WorkflowProposalInput {
  summary: string;
  dnaPath: string;
  before: string;
  after: string;
  promptBefore: string;
  promptAfter: string;
}

export interface WorkflowWorkspaceSource {
  list(): Promise<WorkflowState[]>;
  create(name: string): Promise<WorkflowState>;
  edit(id: string, input: WorkflowEditInput): Promise<WorkflowState>;
  start(id: string): Promise<WorkflowState>;
  pause(id: string): Promise<WorkflowState>;
  resume(id: string): Promise<WorkflowState>;
  advance(id: string): Promise<WorkflowState>;
  queueProposal(
    id: string,
    input: WorkflowProposalInput,
  ): Promise<WorkflowState>;
  resolveApproval(
    id: string,
    approvalId: string,
    decision: "approved" | "rejected",
  ): Promise<WorkflowState>;
  undo(id: string): Promise<WorkflowState>;
  redo(id: string): Promise<WorkflowState>;
  listRestorePoints(id: string): Promise<WorkflowRestorePoint[]>;
  restoreSnapshot(id: string, restorePointId: string): Promise<WorkflowState>;
  audit(id: string): Promise<AuditRecord[]>;
}

export function createWorkflowWorkspaceSource(
  storage: StudioStorage,
): WorkflowWorkspaceSource {
  const service = new WorkflowService(storage);
  return {
    list: () => service.list(),
    create: (name) => service.create(createDefaultWorkflowDefinition(name)),
    edit: async (id, input) => {
      const current = await service.get(id);
      return service.edit(id, {
        ...current.definition,
        name: normalizeName(input.name),
        nodes: current.definition.nodes.map((node) => {
          if (node.kind === "references") {
            return { ...node, enabled: input.referencesEnabled };
          }
          if (node.kind === "context-style") {
            return { ...node, enabled: input.contextStyleEnabled };
          }
          return node;
        }),
      });
    },
    start: (id) => service.start(id),
    pause: (id) => service.pause(id),
    resume: (id) => service.resume(id),
    advance: (id) => service.advance(id),
    queueProposal: (id, input) =>
      service.queueProposal(id, {
        approvalId: `proposal:${crypto.randomUUID()}`,
        summary: normalizeText(input.summary, "Proposal summary"),
        dnaDiff: [
          {
            path: normalizeText(input.dnaPath, "DNA path"),
            before: input.before,
            after: input.after,
            kind: "changed",
          },
        ],
        promptBefore: emptyToNull(input.promptBefore),
        promptAfter: emptyToNull(input.promptAfter),
      }),
    resolveApproval: (id, approvalId, decision) =>
      service.resolveApproval(id, approvalId, decision),
    undo: (id) => service.undo(id),
    redo: (id) => service.redo(id),
    listRestorePoints: (id) => service.listRestorePoints(id),
    restoreSnapshot: (id, restorePointId) =>
      service.restoreSnapshot(id, restorePointId),
    audit: (id) => service.audit(id),
  };
}

export function createDefaultWorkflowDefinition(
  name: string,
): WorkflowDefinition {
  const id = `workflow:${crypto.randomUUID()}`;
  return {
    id,
    name: normalizeName(name),
    version: 1,
    nodes: [
      {
        id: `${id}:prompt`,
        kind: "prompt",
        title: "Prompt",
        enabled: true,
      },
      {
        id: `${id}:references`,
        kind: "references",
        title: "References",
        enabled: true,
      },
      {
        id: `${id}:context-style`,
        kind: "context-style",
        title: "Context / Style",
        enabled: true,
      },
      {
        id: `${id}:generate`,
        kind: "generate",
        title: "Generate",
        enabled: true,
      },
      {
        id: `${id}:results`,
        kind: "results",
        title: "Results",
        enabled: true,
      },
    ],
  };
}

let indexedDbSourcePromise: Promise<WorkflowWorkspaceSource> | null = null;

async function getIndexedDbSource(): Promise<WorkflowWorkspaceSource> {
  if (!indexedDbSourcePromise) {
    indexedDbSourcePromise = (async () => {
      const storage = await IndexedDbStudioStorage.open(
        getLocalRuntime().database,
      );
      return createWorkflowWorkspaceSource(storage);
    })();
  }
  return indexedDbSourcePromise;
}

export const indexedDbWorkflowWorkspaceSource: WorkflowWorkspaceSource = {
  list: async () => (await getIndexedDbSource()).list(),
  create: async (name) => (await getIndexedDbSource()).create(name),
  edit: async (id, input) => (await getIndexedDbSource()).edit(id, input),
  start: async (id) => (await getIndexedDbSource()).start(id),
  pause: async (id) => (await getIndexedDbSource()).pause(id),
  resume: async (id) => (await getIndexedDbSource()).resume(id),
  advance: async (id) => (await getIndexedDbSource()).advance(id),
  queueProposal: async (id, input) =>
    (await getIndexedDbSource()).queueProposal(id, input),
  resolveApproval: async (id, approvalId, decision) =>
    (await getIndexedDbSource()).resolveApproval(id, approvalId, decision),
  undo: async (id) => (await getIndexedDbSource()).undo(id),
  redo: async (id) => (await getIndexedDbSource()).redo(id),
  listRestorePoints: async (id) =>
    (await getIndexedDbSource()).listRestorePoints(id),
  restoreSnapshot: async (id, restorePointId) =>
    (await getIndexedDbSource()).restoreSnapshot(id, restorePointId),
  audit: async (id) => (await getIndexedDbSource()).audit(id),
};

function normalizeName(value: string): string {
  return normalizeText(value, "Workflow name").slice(0, 120);
}

function normalizeText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required`);
  return normalized;
}

function emptyToNull(value: string): string | null {
  const normalized = value.trim();
  return normalized ? normalized : null;
}
