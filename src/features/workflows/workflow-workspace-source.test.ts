import {
  IndexedDbStudioStorage,
} from "@studio/database";
import { LocalDatabase } from "@/infrastructure/local/database";
import { createWorkflowWorkspaceSource } from "./workflow-workspace-source";

describe("workflow workspace source", () => {
  it("reloads workflow definitions and audit history from IndexedDB", async () => {
    const database = new LocalDatabase(
      `workflow-workspace-${crypto.randomUUID()}`,
    );
    try {
      const firstStorage = await IndexedDbStudioStorage.open(database);
      const first = createWorkflowWorkspaceSource(firstStorage);
      const created = await first.create("Persisted recipe");
      await first.edit(created.definition.id, {
        name: "Persisted recipe v2",
        referencesEnabled: false,
        contextStyleEnabled: true,
      });

      const reloadedStorage = await IndexedDbStudioStorage.open(database);
      const reloaded = createWorkflowWorkspaceSource(reloadedStorage);
      const [workflow] = await reloaded.list();
      expect(workflow.definition).toMatchObject({
        name: "Persisted recipe v2",
        version: 2,
      });
      expect(
        workflow.definition.nodes.find(
          (node) => node.kind === "references",
        )?.enabled,
      ).toBe(false);
      await expect(reloaded.audit(workflow.definition.id)).resolves.toHaveLength(
        2,
      );
    } finally {
      await database.delete();
    }
  });
});
