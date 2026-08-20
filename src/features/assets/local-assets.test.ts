import "fake-indexeddb/auto";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import {
  createProject,
  createReferenceAsset,
  getLocalAssetDetail,
  loadLocalAssetBinary,
  listLocalAssets,
  localAssetObjectUrl,
  preservePromptDraft,
  setAssetArchived,
  setAssetProjectMembership,
  toggleFavoriteAsset,
} from "./local-assets";

describe("local asset feature service", () => {
  beforeEach(async () => {
    const { database } = getLocalRuntime();
    await database.delete();
    await database.open();
  });

  it("stores an imported reference as a reusable content-addressed asset", async () => {
    const reference = await createReferenceAsset(
      new File(["reference-bytes"], "Campaign Angle.PNG", {
        type: "image/png",
      }),
    );

    expect(reference).toMatchObject({
      kind: "reference",
      title: "Campaign Angle",
      mimeType: "image/png",
    });
    expect(reference.objectKey).toMatch(/^\/indexeddb\//);
    expect(await localAssetObjectUrl(reference)).toBe("blob:test-object");
    const binary = await loadLocalAssetBinary(reference.versionId);
    expect(binary).toMatchObject({
      id: reference.versionId,
      mimeType: "image/png",
    });
    expect(Array.from(binary.bytes)).toEqual(
      Array.from(new TextEncoder().encode("reference-bytes")),
    );
    await expect(listLocalAssets(["reference"])).resolves.toHaveLength(1);
  });

  it("preserves an outgoing draft before the Studio starts a new session", async () => {
    await preservePromptDraft({
      prompt: "A calm graphite observatory",
      exactPrompt:
        "A calm graphite observatory\n\nContext\nVisual direction: Soft teal light",
      context: {
        projectIntent: "",
        visualDirection: "Soft teal light",
      },
      preset: "landscape",
      references: [],
    });

    const prompts = await listLocalAssets(["prompt"]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toMatchObject({
      title: "A calm graphite observatory",
      tags: ["draft"],
      detail: "A calm graphite observatory",
    });
  });

  it("creates projects and versions favorite metadata instead of overwriting", async () => {
    const project = await createProject(
      "Launch campaign",
      "Reusable product visuals",
    );
    await toggleFavoriteAsset(project.assetId);

    const projects = await listLocalAssets(["project"]);
    expect(projects[0]).toMatchObject({
      title: "Launch campaign",
      detail: "Reusable product visuals",
      tags: ["favorite"],
    });

    const { database } = getLocalRuntime();
    const versions = await database.assetVersions
      .where("assetId")
      .equals(project.assetId)
      .sortBy("revision");
    expect(versions.map((version) => version.revision)).toEqual([1, 2]);
    expect(versions[1].parentVersionIds).toEqual([versions[0].id]);
  });

  it("archives and restores through reversible immutable versions", async () => {
    const project = await createProject("Archive test", "Keep the history");

    await setAssetArchived(project.assetId, true);
    await expect(listLocalAssets(["project"])).resolves.toHaveLength(0);
    const archived = await listLocalAssets(["project"], {
      includeArchived: true,
    });
    expect(archived[0]).toMatchObject({
      archivedAt: expect.any(String),
      revision: 2,
    });

    await setAssetArchived(project.assetId, false);
    const restored = await getLocalAssetDetail(project.assetId);
    expect(restored.summary).toMatchObject({
      archivedAt: null,
      revision: 3,
    });
    expect(restored.versions.map((version) => version.changeReason)).toEqual([
      "Restored asset",
      "Archived asset",
      "Project created",
    ]);
    expect(restored.events.map((event) => event.type)).toEqual([
      "asset.restored",
      "asset.archived",
      "project.created",
    ]);
  });

  it("versions both an asset and project when membership changes", async () => {
    const project = await createProject("Launch board", "Explicit members");
    await preservePromptDraft({
      prompt: "Pearlescent product portrait",
      exactPrompt: "Pearlescent product portrait",
      context: { projectIntent: "", visualDirection: "" },
      preset: "portrait",
      references: [],
    });
    const [prompt] = await listLocalAssets(["prompt"]);

    await setAssetProjectMembership(prompt.assetId, project.assetId, true);
    const assignedPrompt = await getLocalAssetDetail(prompt.assetId);
    const assignedProject = await getLocalAssetDetail(project.assetId);
    expect(assignedPrompt.summary.projectIds).toEqual([project.assetId]);
    expect(assignedPrompt.projects[0].title).toBe("Launch board");
    expect(assignedPrompt.relationships[0]).toMatchObject({
      relation: "belongsToProject",
      relatedTitle: "Launch board",
    });
    expect(assignedProject.members[0].assetId).toBe(prompt.assetId);
    expect(assignedPrompt.versions).toHaveLength(2);
    expect(assignedProject.versions).toHaveLength(2);

    await setAssetProjectMembership(prompt.assetId, project.assetId, false);
    const removedPrompt = await getLocalAssetDetail(prompt.assetId);
    const removedProject = await getLocalAssetDetail(project.assetId);
    expect(removedPrompt.summary.projectIds).toEqual([]);
    expect(removedPrompt.projects).toEqual([]);
    expect(removedProject.members).toEqual([]);
    expect(removedPrompt.versions).toHaveLength(3);
    expect(removedProject.versions).toHaveLength(3);
  });

  it("bounds list reads before resolving current versions", async () => {
    await createProject("Old project", "");
    await createProject("New project", "");
    const projects = await listLocalAssets(["project"], { limit: 1 });
    expect(projects).toHaveLength(1);
  });
});
