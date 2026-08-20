import { z } from "zod";
import { WORKFLOW_NODE_KINDS } from "./types";

const nodeSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(WORKFLOW_NODE_KINDS),
    title: z.string().min(1),
    enabled: z.boolean(),
  })
  .strict();

const definitionSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    version: z.number().int().positive(),
    nodes: z.array(nodeSchema).min(1),
  })
  .strict()
  .superRefine((definition, context) => {
    const ids = new Set<string>();
    for (const [index, node] of definition.nodes.entries()) {
      if (ids.has(node.id)) {
        context.addIssue({
          code: "custom",
          path: ["nodes", index, "id"],
          message: "Workflow node IDs must be unique",
        });
      }
      ids.add(node.id);
    }
    for (const required of ["prompt", "generate", "results"] as const) {
      if (
        definition.nodes.filter((node) => node.kind === required).length !== 1
      ) {
        context.addIssue({
          code: "custom",
          path: ["nodes"],
          message: `Workflow requires exactly one ${required} node`,
        });
      }
    }
    const enabled = definition.nodes.filter((node) => node.enabled);
    const positions = Object.fromEntries(
      enabled.map((node, index) => [node.kind, index]),
    );
    if (
      typeof positions.prompt === "number" &&
      typeof positions.generate === "number" &&
      typeof positions.results === "number" &&
      !(
        positions.prompt < positions.generate &&
        positions.generate < positions.results
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["nodes"],
        message: "Enabled workflow order must be Prompt, Generate, Results",
      });
    }
  });

const diffEntrySchema = z
  .object({
    path: z.string(),
    before: z.unknown().optional(),
    after: z.unknown().optional(),
    kind: z.enum(["added", "removed", "changed"]),
  })
  .strict();

const approvalSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(["generation", "proposal"]),
    nodeId: z.string().nullable(),
    status: z.enum(["pending", "approved", "rejected"]),
    summary: z.string().min(1),
    dnaDiff: z.array(diffEntrySchema),
    promptBefore: z.string().nullable(),
    promptAfter: z.string().nullable(),
    requestedAt: z.string().datetime(),
    resolvedAt: z.string().datetime().nullable(),
  })
  .strict();

const snapshotSchema = z
  .object({
    definition: definitionSchema,
    status: z.enum([
      "idle",
      "running",
      "paused",
      "awaiting-approval",
      "completed",
      "failed",
    ]),
    currentNodeIndex: z.number().int().min(0),
    approvals: z.array(approvalSchema),
  })
  .strict();

export const workflowStateSchema = snapshotSchema
  .extend({
    revision: z.number().int().positive(),
    past: z.array(snapshotSchema),
    future: z.array(snapshotSchema),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export { definitionSchema as workflowDefinitionSchema };

