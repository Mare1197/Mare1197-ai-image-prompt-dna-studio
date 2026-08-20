import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { DnaAddress } from "@studio/prompt-dna";
import {
  REFERENCE_ROLES,
  type PromptDNAId,
  type ReferenceId,
} from "@studio/shared-types";
import type {
  ReferenceExtractionReport,
} from "@studio/reference-engine";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { ReferenceWorkspace } from "./reference-workspace";
import type {
  ReferenceWorkspacePreview,
  ReferenceWorkspaceSnapshot,
  ReferenceWorkspaceSource,
} from "./reference-workspace-source";

describe("Reference workspace UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("exposes six active cards and every role/control through the feature source", async () => {
    const snapshot = workspaceSnapshot();
    const source = fakeSource(snapshot);
    render(<ReferenceWorkspace source={source} />);

    expect(
      await screen.findByRole("heading", { name: "References" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/active · 6\+ ready/i)).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(6);

    const firstCard = screen.getAllByRole("article")[0];
    const roleSelect = within(firstCard).getByLabelText(
      "Roles for Reference 1",
    );
    expect(within(roleSelect).getAllByRole("option")).toHaveLength(
      REFERENCE_ROLES.length,
    );
    expect(
      within(roleSelect).getByRole("option", { name: "Monster Design" }),
    ).toBeInTheDocument();
    expect(
      within(roleSelect).getByRole("option", { name: "Vehicle Model" }),
    ).toBeInTheDocument();
    expect(
      within(roleSelect).getByRole("option", { name: "Lingerie" }),
    ).toBeInTheDocument();

    fireEvent.change(within(firstCard).getByDisplayValue("Include"), {
      target: { value: "ignore" },
    });
    await waitFor(() =>
      expect(source.update).toHaveBeenCalledWith(
        "reference-1",
        { state: "ignore" },
      ),
    );

    const notes = within(firstCard).getByPlaceholderText(
      "Describe what should be used or ignored.",
    );
    fireEvent.change(notes, { target: { value: "Use only the lighting." } });
    fireEvent.blur(notes);
    await waitFor(() =>
      expect(source.update).toHaveBeenCalledWith(
        "reference-1",
        { notes: "Use only the lighting." },
      ),
    );

    fireEvent.click(
      within(firstCard).getByLabelText("Enable normalized crop"),
    );
    await waitFor(() =>
      expect(source.update).toHaveBeenCalledWith(
        "reference-1",
        { crop: { x: 0, y: 0, width: 1, height: 1 } },
      ),
    );

    fireEvent.click(
      within(firstCard).getByRole("button", {
        name: "Lock Reference 1",
      }),
    );
    await waitFor(() =>
      expect(source.setLocked).toHaveBeenCalledWith("reference-1", true),
    );
  });

  it("imports multiple images and keeps extraction review explicit", async () => {
    const snapshot = workspaceSnapshot();
    const target = snapshot.items[0].extractionTargets[0];
    const preview = extractionPreview(
      snapshot.items[0].referenceId,
      target.target,
    );
    const source = fakeSource(snapshot, preview);
    render(<ReferenceWorkspace source={source} />);
    const heading = await screen.findByRole("heading", {
      name: "References",
    });
    expect(heading).toBeInTheDocument();

    const input = screen.getByLabelText("Import reference images");
    const files = [
      new File(["one"], "one.png", { type: "image/png" }),
      new File(["two"], "two.png", { type: "image/png" }),
    ];
    fireEvent.change(input, { target: { files } });
    await waitFor(() =>
      expect(source.importFiles).toHaveBeenCalledWith(files),
    );

    const firstCard = screen.getAllByRole("article")[0];
    fireEvent.click(
      within(firstCard).getByRole("checkbox", {
        name: /camera/i,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /review 1 selected/i }),
    );
    await waitFor(() =>
      expect(source.previewExtractions).toHaveBeenCalledWith([
        {
          referenceId: "reference-1",
          targetKey: target.key,
        },
      ]),
    );
    expect(
      await screen.findByText("No lock or compatibility conflicts found."),
    ).toBeInTheDocument();
    expect(screen.getByText("ready")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Apply to Prompt DNA" }),
    );
    await waitFor(() =>
      expect(source.applyExtractions).toHaveBeenCalledWith(
        preview.report,
        [preview.proposals[0].id],
      ),
    );
  });

  it("renders configuration and competing-proposal conflicts as text", async () => {
    const snapshot = workspaceSnapshot();
    snapshot.issues = [
      {
        code: "focus-outside-crop",
        severity: "warning",
        message: "Focus is outside the selected crop.",
        referenceId: "reference-1" as ReferenceId,
        target: null,
        proposalIds: [],
      },
    ];
    const target = snapshot.items[0].extractionTargets[0];
    const preview = extractionPreview(
      snapshot.items[0].referenceId,
      target.target,
    );
    preview.report.warnings = [
      {
        code: "competing-extraction-proposals",
        severity: "warning",
        message: "Choose one interpretation or branch.",
        referenceId: null,
        target: target.target,
        proposalIds: [preview.proposals[0].id],
      },
    ];
    const source = fakeSource(snapshot, preview);
    render(<ReferenceWorkspace source={source} />);
    await screen.findByRole("heading", { name: "References" });
    expect(
      screen.getByText("Focus is outside the selected crop."),
    ).toBeInTheDocument();

    const firstCard = screen.getAllByRole("article")[0];
    fireEvent.click(
      within(firstCard).getByRole("checkbox", { name: /camera/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /review 1 selected/i }),
    );
    expect(
      await screen.findByText("Choose one interpretation or branch."),
    ).toBeInTheDocument();
  });
});

function fakeSource(
  snapshot: ReferenceWorkspaceSnapshot,
  preview?: ReferenceWorkspacePreview,
): ReferenceWorkspaceSource {
  return {
    load: vi.fn(async () => structuredClone(snapshot)),
    importFiles: vi.fn(async () => structuredClone(snapshot)),
    update: vi.fn(async () => structuredClone(snapshot)),
    setLocked: vi.fn(async () => structuredClone(snapshot)),
    remove: vi.fn(async () => structuredClone(snapshot)),
    linkPromptVersion: vi.fn(async () => structuredClone(snapshot)),
    previewExtractions: vi.fn(async () =>
      structuredClone(
        preview ??
          extractionPreview(
            snapshot.items[0].referenceId,
            snapshot.items[0].extractionTargets[0].target,
          ),
      ),
    ),
    applyExtractions: vi.fn(async () => structuredClone(snapshot)),
  };
}

function workspaceSnapshot(): ReferenceWorkspaceSnapshot {
  const cameraTarget: DnaAddress = {
    scope: "document",
    path: "/camera",
  };
  return {
    dnaId: "reference-dna",
    dnaUpdatedAt: "2026-07-31T08:00:00.000Z",
    items: Array.from({ length: 6 }, (_, index) => ({
      referenceId: `reference-${index + 1}` as ReferenceId,
      assetId: `asset-${index + 1}`,
      assetVersionId: `asset-version-${index + 1}` as never,
      title: `Reference ${index + 1}`,
      previewUrl: null,
      roles: ["cameraAngle"],
      priority: 100 - index,
      weight: 0.7,
      crop: null,
      focusRegions: [],
      state: "include",
      locked: false,
      notes: "",
      promptVersionId: null,
      populatedTargets: [],
      extractionTargets: [
        {
          key: "document/camera",
          label: "Camera",
          role: "cameraAngle",
          target: cameraTarget,
        },
      ],
    })),
    issues: [],
    activeCount: 6,
    minimumCapacity: 6,
  };
}

function extractionPreview(
  referenceId: ReferenceId,
  target: DnaAddress,
): ReferenceWorkspacePreview {
  const proposalId = `proposal:${referenceId}`;
  const report: ReferenceExtractionReport = {
    dnaId: "reference-dna" as PromptDNAId,
    dnaUpdatedAt: "2026-07-31T08:00:00.000Z",
    allowedTargets: [target],
    proposals: [
      {
        id: proposalId,
        referenceId,
        assetVersionId: "asset-version-1" as never,
        role: "cameraAngle",
        target,
        value: {
          entryId: null,
          description: "Reference-guided camera",
          details: [],
          lens: "35mm",
          angle: "low angle",
        },
        confidence: 0.8,
        explanation: "Use the camera geometry from Reference 1.",
        status: "ready",
        issueCodes: [],
      },
    ],
    warnings: [],
  };
  return {
    report,
    proposals: [
      {
        ...report.proposals[0],
        label: "Camera",
        referenceTitle: "Reference 1",
      },
    ],
  };
}
