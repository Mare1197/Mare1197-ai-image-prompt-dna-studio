import { fireEvent, render, screen } from "@testing-library/react";
import {
  createPromptProposal,
  PromptArchitectToolbar,
} from "./components/prompt-architect-toolbar";

describe("Prompt Architect actions", () => {
  it("stages positive reframing without overwriting the raw prompt", () => {
    const apply = vi.fn();
    const status = vi.fn();
    const rawPrompt =
      "Do not change the car, do not merge subjects, no thick soles";

    render(
      <PromptArchitectToolbar
        activeCleanPrompt={rawPrompt}
        onApplyPrompt={apply}
        onSavePrompt={vi.fn()}
        onStatus={status}
        prompt={rawPrompt}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /positive reframe/i }),
    );

    expect(apply).not.toHaveBeenCalled();
    const proposal = screen.getByRole("textbox", {
      name: /proposed prompt/i,
    }) as HTMLTextAreaElement;
    expect(proposal.value).toContain("preserve the exact vehicle model");
    expect(proposal.value).toContain(
      "render every subject as a separate body",
    );
    expect(proposal.value).toContain(
      "flat, slim, traditionally proportioned",
    );

    fireEvent.click(
      screen.getByRole("button", { name: /apply suggestion/i }),
    );
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][0]).not.toBe(rawPrompt);
  });

  it("keeps repair deterministic and exposes five reviewable directions", () => {
    expect(createPromptProposal("repair", "  a car,,,   at night  ").value).toBe(
      "a car, at night",
    );

    render(
      <PromptArchitectToolbar
        activeCleanPrompt="A car at night"
        onApplyPrompt={vi.fn()}
        onSavePrompt={vi.fn()}
        onStatus={vi.fn()}
        prompt="A car at night"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /variations/i }));
    const directions = screen.getByRole("group", {
      name: /default variation directions/i,
    });
    expect(directions).toBeInTheDocument();
    for (const label of [
      "Cinematic",
      "Editorial",
      "Camera",
      "Lighting",
      "Creative",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }
  });
});
