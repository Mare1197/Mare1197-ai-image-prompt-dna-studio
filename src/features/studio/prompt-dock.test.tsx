import { fireEvent, render, screen, within } from "@testing-library/react";
import { StudioScreen } from "./studio-screen";
import { useStudioStore } from "./studio-store";

describe("PromptDock", () => {
  beforeEach(() => {
    useStudioStore.setState({
      openLayer: null,
      preparedIntent: null,
      preset: "landscape",
      prompt: "",
      referenceFiles: [],
      context: { projectIntent: "", visualDirection: "" },
    });
  });

  it("offers only the four named preset sizes with Landscape selected by default", () => {
    render(<StudioScreen />);

    const trigger = screen.getByRole("button", { name: /landscape \(16:9\)/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);

    const choices = screen.getByRole("radiogroup", { name: /preset size/i });
    expect(within(choices).getAllByRole("radio")).toHaveLength(4);
    expect(within(choices).getByRole("radio", { name: /square \(1:1\)/i })).toBeInTheDocument();
    expect(within(choices).getByRole("radio", { name: /portrait \(4:5\)/i })).toBeInTheDocument();
    expect(within(choices).getByRole("radio", { name: /story \(9:16\)/i })).toBeInTheDocument();
    expect(within(choices).getByRole("radio", { name: /landscape \(16:9\)/i })).toBeChecked();
  });

  it("never exposes low-level generation controls", () => {
    render(<StudioScreen />);

    for (const forbiddenLabel of [
      /quality/i,
      /sampler/i,
      /scheduler/i,
      /pixel width/i,
      /pixel height/i,
    ]) {
      expect(screen.queryByText(forbiddenLabel)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(forbiddenLabel)).not.toBeInTheDocument();
    }
  });

  it("keeps the original prompt visible, copyable, and unchanged after preparing generation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    useStudioStore.setState({
      context: {
        projectIntent: "A calm launch campaign",
        visualDirection: "Graphite surfaces and soft teal light",
      },
    });
    render(<StudioScreen />);

    const prompt = screen.getByRole("textbox", {
      name: /describe what you want to create/i,
    });
    fireEvent.change(prompt, { target: { value: "A quiet graphite observatory" } });

    const finalPromptPreview = screen.getByLabelText(/exact final prompt/i);
    expect(finalPromptPreview).toHaveTextContent("A quiet graphite observatory");
    expect(finalPromptPreview).toHaveTextContent("Project intent: A calm launch campaign");
    expect(finalPromptPreview).toHaveTextContent(
      "Visual direction: Graphite surfaces and soft teal light",
    );

    fireEvent.click(screen.getByRole("button", { name: /copy final prompt/i }));
    expect(writeText).toHaveBeenCalledWith(
      "A quiet graphite observatory\n\nContext\nProject intent: A calm launch campaign\nVisual direction: Graphite surfaces and soft teal light",
    );

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    expect(prompt).toHaveValue("A quiet graphite observatory");
    expect(await screen.findByRole("status")).toHaveTextContent(
      /local generation intent prepared/i,
    );
    expect(useStudioStore.getState().preparedIntent).toMatchObject({
      context: {
        projectIntent: "A calm launch campaign",
        visualDirection: "Graphite surfaces and soft teal light",
      },
      finalPrompt: {
        sourceText: "A quiet graphite observatory",
        providerBoundText:
          "A quiet graphite observatory\n\nContext\nProject intent: A calm launch campaign\nVisual direction: Graphite surfaces and soft teal light",
      },
      modelId: null,
      preset: "landscape",
    });
  });

  it("keeps provider-bound text identical to the source when context is empty", async () => {
    render(<StudioScreen />);

    const prompt = screen.getByRole("textbox", {
      name: /describe what you want to create/i,
    });
    fireEvent.change(prompt, { target: { value: "An untouched source prompt" } });

    expect(screen.getByLabelText(/exact final prompt/i)).toHaveTextContent(
      "An untouched source prompt",
    );

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      /local generation intent prepared/i,
    );
    expect(useStudioStore.getState().preparedIntent?.finalPrompt).toMatchObject({
      sourceText: "An untouched source prompt",
      providerBoundText: "An untouched source prompt",
    });
  });

  it("provides an explicit Clear action and an auto-growing, manually resizable prompt", () => {
    render(<StudioScreen />);

    const prompt = screen.getByRole("textbox", {
      name: /describe what you want to create/i,
    });
    expect(prompt).toHaveAttribute("data-autogrow", "true");

    fireEvent.change(prompt, { target: { value: "Keep this until I clear it" } });
    fireEvent.click(screen.getByRole("button", { name: /^clear prompt$/i }));

    expect(prompt).toHaveValue("");
  });
});
