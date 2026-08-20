import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { applyPreset, type PresetDefinition } from "@studio/preset-engine";
import { createPromptDNA, type DnaAddress } from "@studio/prompt-dna";
import type { PromptDNAId } from "@studio/shared-types";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { PresetWorkspace } from "./preset-workspace";
import type {
  PresetWorkspaceSnapshot,
  PresetWorkspaceSource,
} from "./preset-workspace-source";

const NOW = "2026-07-31T00:00:00.000Z";

describe("preset workspace UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("creates a preset and requires a visible preview before explicit apply", async () => {
    const dna = createPromptDNA({
      id: "preset-ui-dna" as PromptDNAId,
      goal: { title: "Preset UI", intent: "Test a preset" },
      originalPrompt: "A portrait",
      now: NOW,
    });
    dna.lighting = {
      entryId: null,
      description: "soft light",
      details: [],
      direction: "side",
      contrast: "soft",
    };
    const target: DnaAddress = {
      scope: "document",
      path: "/lighting/contrast",
    };
    const preset: PresetDefinition = {
      id: "preset:contrast",
      name: "Editorial contrast",
      description: "Increase only contrast.",
      tags: ["lighting"],
      targets: [target],
      operations: [{ op: "set", target, value: "high contrast" }],
      createdAt: NOW,
      updatedAt: NOW,
    };
    const snapshot: PresetWorkspaceSnapshot = {
      activeDna: dna,
      presets: [preset],
      recipes: [],
    };
    const result = applyPreset(dna, preset, { now: NOW });
    const source: PresetWorkspaceSource = {
      load: vi.fn().mockResolvedValue(snapshot),
      createPreset: vi.fn().mockResolvedValue(preset),
      createRecipe: vi.fn(),
      previewPreset: vi.fn().mockResolvedValue({
        kind: "preset",
        id: preset.id,
        name: preset.name,
        sourceDnaId: dna.id,
        result,
      }),
      previewRecipe: vi.fn(),
      applyPreview: vi.fn().mockResolvedValue(result.dna),
      exportLibrary: vi.fn(),
      importLibrary: vi.fn(),
    };

    render(<PresetWorkspace source={source} />);
    expect(
      await screen.findByRole("heading", { name: /presets & recipes/i }),
    ).toBeInTheDocument();
    expect(source.applyPreview).not.toHaveBeenCalled();

    fireEvent.change(screen.getAllByLabelText(/^name$/i)[0], {
      target: { value: "New light" },
    });
    fireEvent.change(screen.getByLabelText(/preset field value/i), {
      target: { value: "hard side light" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save preset/i }));
    await waitFor(() => expect(source.createPreset).toHaveBeenCalledTimes(1));

    fireEvent.click(
      screen.getByRole("button", { name: /preview changes/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Editorial contrast" }),
    ).toBeInTheDocument();
    expect(screen.getByText("soft")).toBeInTheDocument();
    expect(screen.getByText("high contrast")).toBeInTheDocument();
    expect(source.applyPreview).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /apply reviewed changes/i }),
    );
    await waitFor(() => expect(source.applyPreview).toHaveBeenCalledTimes(1));
  });
});
