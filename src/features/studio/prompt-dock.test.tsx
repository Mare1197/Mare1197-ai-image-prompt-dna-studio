import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StudioScreen } from "./studio-screen";
import { useStudioStore } from "./studio-store";
import type { ProviderEndpoint } from "@/domain/generations/types";

const selectedEndpoint = {
  id: "hf-inference:test:model",
  providerId: "huggingface-inference",
  providerName: "test-provider",
  modelId: "test/model",
  label: "Test hosted model",
  quotaClass: "monthly-credit",
  capability: "text-to-image",
  health: "live",
  sourceUrl: "https://huggingface.co/test/model",
  enabled: true,
  disabledReason: null,
  verifiedAt: "2026-07-28T00:00:00.000Z",
} as ProviderEndpoint;

describe("PromptDock", () => {
  beforeEach(() => {
    useStudioStore.setState({
      openLayer: null,
      preparedIntent: null,
      preset: "landscape",
      prompt: "",
      references: [],
      context: { projectIntent: "", visualDirection: "" },
      preferredEndpointId: selectedEndpoint.id,
      selectedEndpoint,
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
    expect(
      within(choices).getByRole("radio", { name: /landscape \(16:9\)/i }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("changes the named preset through an explicit radio button", () => {
    render(<StudioScreen />);

    fireEvent.click(
      screen.getByRole("button", { name: /landscape \(16:9\)/i }),
    );
    fireEvent.click(
      screen.getByRole("radio", { name: /portrait \(4:5\)/i }),
    );

    expect(
      screen.getByRole("button", { name: /portrait \(4:5\)/i }),
    ).toBeInTheDocument();
    expect(useStudioStore.getState().preset).toBe("portrait");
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

  it("never silently submits references to a text-only hosted route", () => {
    useStudioStore.setState({
      prompt: "A product portrait",
      references: [
        {
          assetId: "reference-1",
          versionId: "reference-version-1",
          title: "Front angle",
          role: "productIdentity",
        },
      ],
    });
    render(<StudioScreen />);

    expect(screen.getByRole("button", { name: /^generate$/i })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /does not accept reference images/i,
    );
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

    const finalPromptPreview = screen.getByLabelText(/exact generation prompt/i);
    expect(finalPromptPreview).toHaveTextContent("A quiet graphite observatory");
    expect(finalPromptPreview).toHaveTextContent("Project intent: A calm launch campaign");
    expect(finalPromptPreview).toHaveTextContent(
      "Visual direction: Graphite surfaces and soft teal light",
    );

    fireEvent.click(screen.getByRole("button", { name: /copy generation prompt/i }));
    expect(writeText).toHaveBeenCalledWith(
      "A quiet graphite observatory\n\nContext\nProject intent: A calm launch campaign\nVisual direction: Graphite surfaces and soft teal light",
    );

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    expect(prompt).toHaveValue("A quiet graphite observatory");
    expect(await screen.findByRole("status")).toHaveTextContent(
      /prompt and settings ready for review/i,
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
      endpoint: expect.objectContaining({ id: selectedEndpoint.id }),
      preset: "landscape",
    });
  });

  it("keeps provider-bound text identical to the source when context is empty", async () => {
    render(<StudioScreen />);

    const prompt = screen.getByRole("textbox", {
      name: /describe what you want to create/i,
    });
    fireEvent.change(prompt, { target: { value: "An untouched source prompt" } });

    expect(screen.getByLabelText(/exact generation prompt/i)).toHaveTextContent(
      "An untouched source prompt",
    );

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      /prompt and settings ready for review/i,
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

  it.each([
    ["prompt", () => useStudioStore.getState().setPrompt("Edited prompt")],
    [
      "context",
      () => useStudioStore.getState().setContext({
        projectIntent: "Edited intent",
        visualDirection: "Edited direction",
      }),
    ],
    ["preset", () => useStudioStore.getState().setPreset("square")],
    [
      "references",
      () => useStudioStore.getState().setReferences([
        {
          assetId: "reference-1",
          versionId: "reference-version-1",
          title: "New reference",
          role: "generalInspiration",
        },
      ]),
    ],
  ])("clears the prepared review when %s changes", async (_field, edit) => {
    useStudioStore.setState({ prompt: "Ready to prepare" });
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      /prompt and settings ready for review/i,
    );

    act(edit);
    expect(useStudioStore.getState().preparedIntent).toBeNull();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });

  it("invalidates a prepared review when Clear is used", async () => {
    useStudioStore.setState({ prompt: "Clear after preparing" });
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    await screen.findByRole("status");
    fireEvent.click(screen.getByRole("button", { name: /go back/i }));
    fireEvent.click(screen.getByRole("button", { name: /^clear prompt$/i }));

    expect(useStudioStore.getState().preparedIntent).toBeNull();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });

  it("keeps the prepared review when only a transient layer changes", async () => {
    useStudioStore.setState({ prompt: "Prepared prompt" });
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
    await screen.findByRole("status");
    const preparedIntent = useStudioStore.getState().preparedIntent;

    act(() => useStudioStore.getState().setOpenLayer("model"));
    expect(useStudioStore.getState().preparedIntent).toBe(preparedIntent);
    expect(screen.getByRole("status")).toHaveTextContent(/ready for review/i);
  });

  it("uses task-oriented generation copy in the production UI", async () => {
    useStudioStore.setState({
      selectedEndpoint: null,
      preferredEndpointId: null,
    });
    render(<StudioScreen />);

    expect(screen.getByText("Exact generation prompt", { selector: "summary" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^model$/i }));
    expect(
      await screen.findByText(/no live hosted model is available/i),
    ).toBeInTheDocument();
    for (const implementationPhrase of [
      /runtime-verified model catalog/i,
      /provider-bound prompt/i,
      /local generation intent/i,
      /provider call/i,
    ]) {
      expect(screen.queryByText(implementationPhrase)).not.toBeInTheDocument();
    }
  });
});
