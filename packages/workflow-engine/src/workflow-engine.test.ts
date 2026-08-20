import { InMemoryStudioStorage } from "../../../database";
import { WorkflowService } from "./service";
import type { WorkflowDefinition } from "./types";

const T0 = "2026-07-30T00:00:00.000Z";

describe("workflow engine", () => {
  it("accepts only the five semantic node kinds and safe execution order", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await expect(service.create(definition(), T0)).resolves.toMatchObject({
      status: "idle",
      revision: 1,
    });
    await expect(
      service.create(
        {
          ...definition("bad"),
          nodes: [
            ...definition("bad").nodes,
            {
              id: "sampler",
              kind: "sampler",
              title: "Sampler",
              enabled: true,
            },
          ],
        } as unknown as WorkflowDefinition,
        T0,
      ),
    ).rejects.toThrow();
    await expect(
      service.create(
        {
          ...definition("order"),
          nodes: [
            node("generate", "generate"),
            node("prompt", "prompt"),
            node("results", "results"),
          ],
        },
        T0,
      ),
    ).rejects.toThrow("Prompt, Generate, Results");
  });

  it("persists edits and supports undo, redo, and restore semantics", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    const initial = await service.create(definition(), T0);
    const editedDefinition = {
      ...initial.definition,
      nodes: initial.definition.nodes.map((item) =>
        item.kind === "references" ? { ...item, enabled: false } : item,
      ),
    };
    const edited = await service.edit(
      initial.definition.id,
      editedDefinition,
      "2026-07-30T00:01:00.000Z",
    );
    expect(edited.definition.version).toBe(2);
    expect(edited.definition.nodes[1].enabled).toBe(false);

    const undone = await service.undo(
      initial.definition.id,
      "2026-07-30T00:02:00.000Z",
    );
    expect(undone.definition.version).toBe(1);
    expect(undone.definition.nodes[1].enabled).toBe(true);
    const redone = await service.redo(
      initial.definition.id,
      "2026-07-30T00:03:00.000Z",
    );
    expect(redone.definition.version).toBe(2);
    expect(redone.definition.nodes[1].enabled).toBe(false);
  });

  it("restores an explicitly selected snapshot and rejects stale selections", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    const initial = await service.create(definition(), T0);
    await service.edit(
      initial.definition.id,
      {
        ...initial.definition,
        name: "Edited workflow",
        nodes: initial.definition.nodes.map((item) =>
          item.kind === "references" ? { ...item, enabled: false } : item,
        ),
      },
      "2026-07-30T00:01:00.000Z",
    );

    const [initialPoint] = await service.listRestorePoints(initial.definition.id);
    const restored = await service.restoreSnapshot(
      initial.definition.id,
      initialPoint.id,
      "2026-07-30T00:02:00.000Z",
    );
    expect(restored.definition).toMatchObject({
      name: "Prompt to result",
      version: 1,
    });
    expect(restored.definition.nodes[1].enabled).toBe(true);
    expect(
      (await service.audit(initial.definition.id)).at(-1)?.action,
    ).toBe("workflow.restored");

    await expect(
      service.restoreSnapshot(
        initial.definition.id,
        initialPoint.id,
        "2026-07-30T00:03:00.000Z",
      ),
    ).rejects.toThrow(/stale/i);

    const undoRestore = await service.undo(
      initial.definition.id,
      "2026-07-30T00:04:00.000Z",
    );
    expect(undoRestore.definition.name).toBe("Edited workflow");
  });

  it("pauses and resumes without losing the current ordered node", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await service.create(definition(), T0);
    await service.start("workflow-1", "2026-07-30T00:01:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:02:00.000Z");
    const paused = await service.pause(
      "workflow-1",
      "2026-07-30T00:03:00.000Z",
    );
    expect(paused.currentNodeIndex).toBe(1);
    const resumed = await service.resume(
      "workflow-1",
      "2026-07-30T00:04:00.000Z",
    );
    expect(resumed).toMatchObject({ status: "running", currentNodeIndex: 1 });
  });

  it("requires explicit generation approval and records the decision", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await service.create(definition(), T0);
    await service.start("workflow-1", "2026-07-30T00:01:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:02:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:03:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:04:00.000Z");
    const waiting = await service.advance(
      "workflow-1",
      "2026-07-30T00:05:00.000Z",
    );
    expect(waiting.status).toBe("awaiting-approval");
    expect(waiting.approvals).toHaveLength(1);

    const approved = await service.resolveApproval(
      "workflow-1",
      waiting.approvals[0].id,
      "approved",
      "2026-07-30T00:06:00.000Z",
    );
    expect(approved.status).toBe("running");
    const afterGenerate = await service.advance(
      "workflow-1",
      "2026-07-30T00:07:00.000Z",
    );
    expect(afterGenerate.currentNodeIndex).toBe(4);
    const completed = await service.advance(
      "workflow-1",
      "2026-07-30T00:08:00.000Z",
    );
    expect(completed.status).toBe("completed");
  });

  it("requires a new generation approval when a completed workflow is rerun", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await service.create(definition(), T0);
    await service.start("workflow-1", "2026-07-30T00:01:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:02:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:03:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:04:00.000Z");
    const firstApproval = await service.advance(
      "workflow-1",
      "2026-07-30T00:05:00.000Z",
    );
    await service.resolveApproval(
      "workflow-1",
      firstApproval.approvals[0].id,
      "approved",
      "2026-07-30T00:06:00.000Z",
    );
    await service.advance("workflow-1", "2026-07-30T00:07:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:08:00.000Z");

    const restarted = await service.start(
      "workflow-1",
      "2026-07-30T00:09:00.000Z",
    );
    expect(restarted.approvals).toEqual([]);
    await service.advance("workflow-1", "2026-07-30T00:10:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:11:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:12:00.000Z");
    const secondApproval = await service.advance(
      "workflow-1",
      "2026-07-30T00:13:00.000Z",
    );
    expect(secondApproval.status).toBe("awaiting-approval");
    expect(secondApproval.approvals).toHaveLength(1);
    expect(secondApproval.approvals[0].status).toBe("pending");
  });

  it("keeps proposal DNA/prompt diffs reviewable and never auto-applies them", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await service.create(definition(), T0);
    const queued = await service.queueProposal(
      "workflow-1",
      {
        approvalId: "proposal-1",
        summary: "Change only camera angle",
        dnaDiff: [
          {
            path: "/camera/angle",
            before: "low",
            after: "overhead",
            kind: "changed",
          },
        ],
        promptBefore: "Low camera.",
        promptAfter: "Overhead camera.",
      },
      "2026-07-30T00:01:00.000Z",
    );
    expect(queued.status).toBe("awaiting-approval");
    expect(queued.approvals[0]).toMatchObject({
      status: "pending",
      promptBefore: "Low camera.",
      promptAfter: "Overhead camera.",
    });
    const rejected = await service.resolveApproval(
      "workflow-1",
      "proposal-1",
      "rejected",
      "2026-07-30T00:02:00.000Z",
    );
    expect(rejected.status).toBe("paused");
    expect(rejected.approvals[0].status).toBe("rejected");
  });

  it("stays paused at the approval gate until every pending review resolves", async () => {
    const service = new WorkflowService(new InMemoryStudioStorage());
    await service.create(definition(), T0);
    await service.start("workflow-1", "2026-07-30T00:01:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:02:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:03:00.000Z");
    await service.advance("workflow-1", "2026-07-30T00:04:00.000Z");
    const generationGate = await service.advance(
      "workflow-1",
      "2026-07-30T00:05:00.000Z",
    );
    const withProposal = await service.queueProposal(
      "workflow-1",
      {
        approvalId: "proposal-pending",
        summary: "Review camera adjustment",
        dnaDiff: [],
        promptBefore: null,
        promptAfter: null,
      },
      "2026-07-30T00:06:00.000Z",
    );
    expect(withProposal.approvals.filter((item) => item.status === "pending"))
      .toHaveLength(2);

    const generationApproved = await service.resolveApproval(
      "workflow-1",
      generationGate.approvals[0].id,
      "approved",
      "2026-07-30T00:07:00.000Z",
    );
    expect(generationApproved.status).toBe("awaiting-approval");
    const allResolved = await service.resolveApproval(
      "workflow-1",
      "proposal-pending",
      "approved",
      "2026-07-30T00:08:00.000Z",
    );
    expect(allResolved.status).toBe("paused");
  });

  it("stores an append-only audit trail and survives storage restoration", async () => {
    const storage = new InMemoryStudioStorage();
    const service = new WorkflowService(storage);
    await service.create(definition(), T0);
    await service.start("workflow-1", "2026-07-30T00:01:00.000Z");
    await service.pause("workflow-1", "2026-07-30T00:02:00.000Z");
    const audit = await service.audit("workflow-1");
    expect(audit.map((item) => item.action)).toEqual([
      "workflow.created",
      "workflow.started",
      "workflow.paused",
    ]);

    const restoredStorage = new InMemoryStudioStorage({
      initialSnapshot: await storage.snapshot(),
    });
    const restored = await new WorkflowService(restoredStorage).get("workflow-1");
    expect(restored).toMatchObject({ status: "paused", revision: 3 });
  });
});

function definition(id = "workflow-1"): WorkflowDefinition {
  return {
    id,
    name: "Prompt to result",
    version: 1,
    nodes: [
      node("prompt", "prompt"),
      node("references", "references"),
      node("context", "context-style"),
      node("generate", "generate"),
      node("results", "results"),
    ],
  };
}

function node(id: string, kind: WorkflowDefinition["nodes"][number]["kind"]) {
  return {
    id,
    kind,
    title: kind.replace("-", " "),
    enabled: true,
  };
}
