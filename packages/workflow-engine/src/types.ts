import type { PromptDNADiffEntry } from "../../prompt-dna/src";

export const WORKFLOW_NODE_KINDS = [
  "prompt",
  "references",
  "context-style",
  "generate",
  "results",
] as const;

export type WorkflowNodeKind = (typeof WORKFLOW_NODE_KINDS)[number];

export interface WorkflowNode {
  id: string;
  kind: WorkflowNodeKind;
  title: string;
  enabled: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: number;
  nodes: WorkflowNode[];
}

export type WorkflowRunStatus =
  | "idle"
  | "running"
  | "paused"
  | "awaiting-approval"
  | "completed"
  | "failed";

export interface WorkflowApproval {
  id: string;
  kind: "generation" | "proposal";
  nodeId: string | null;
  status: "pending" | "approved" | "rejected";
  summary: string;
  dnaDiff: PromptDNADiffEntry[];
  promptBefore: string | null;
  promptAfter: string | null;
  requestedAt: string;
  resolvedAt: string | null;
}

export interface WorkflowSnapshot {
  definition: WorkflowDefinition;
  status: WorkflowRunStatus;
  currentNodeIndex: number;
  approvals: WorkflowApproval[];
}

export interface WorkflowState extends WorkflowSnapshot {
  revision: number;
  past: WorkflowSnapshot[];
  future: WorkflowSnapshot[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRestorePoint {
  id: string;
  workflowId: string;
  sourceRevision: number;
  historyIndex: number;
  definitionName: string;
  definitionVersion: number;
  status: WorkflowRunStatus;
  currentNodeIndex: number;
  approvalCount: number;
}

export interface WorkflowAuditEntry {
  action: string;
  workflowId: string;
  details: Record<string, unknown>;
  createdAt: string;
}
