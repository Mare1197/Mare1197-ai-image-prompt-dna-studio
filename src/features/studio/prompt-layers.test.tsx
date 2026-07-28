import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StudioScreen } from "./studio-screen";
import { useStudioStore } from "./studio-store";

describe("prompt dock transient layers", () => {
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

  it("shows an honest empty model popover and keeps only one anchored layer open", async () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^model$/i }));
    expect(
      await screen.findByText(/no live hosted model is available/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /landscape \(16:9\)/i }));
    expect(
      screen.queryByText(/no live hosted model is available/i),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: /preset size/i })).toBeInTheDocument();
  });

  it("dismisses anchored popovers with Escape or outside click and restores trigger focus", async () => {
    render(<StudioScreen />);

    const modelTrigger = screen.getByRole("button", { name: /^model$/i });
    fireEvent.click(modelTrigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText(/no hosted image models available yet/i)).not.toBeInTheDocument();
    await waitFor(() => expect(modelTrigger).toHaveFocus());

    const presetTrigger = screen.getByRole("button", { name: /landscape \(16:9\)/i });
    fireEvent.click(presetTrigger);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      fireEvent.pointerDown(document.body);
    });
    await waitFor(() => {
      expect(screen.queryByRole("radiogroup", { name: /preset size/i })).not.toBeInTheDocument();
    });
    await waitFor(() => expect(presetTrigger).toHaveFocus());
  });

  it("attaches modal uploads only to the current prompt without implying they were saved", () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^add images$/i }));
    expect(screen.getByRole("button", { name: /upload from device/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /select saved references/i }));

    const dialog = screen.getByRole("dialog", { name: /saved references/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: /search saved references/i })).toBeInTheDocument();
    expect(screen.getByText(/no saved references yet/i)).toBeInTheDocument();
    expect(screen.getByText(/uploads attach only to this prompt and are not saved/i)).toBeInTheDocument();

    const modalFile = new File(["chosen-from-modal"], "studio-angle.png", {
      type: "image/png",
    });
    fireEvent.change(screen.getByLabelText(/choose reference image files/i), {
      target: { files: [modalFile] },
    });
    expect(screen.getByText("studio-angle.png")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^add images$/i }));
    fireEvent.click(screen.getByRole("button", { name: /select saved references/i }));
    const reopenedDialog = screen.getByRole("dialog", { name: /saved references/i });
    expect(within(reopenedDialog).getByText(/no saved references yet/i)).toBeInTheDocument();
    expect(within(reopenedDialog).queryByText("studio-angle.png")).not.toBeInTheDocument();
  });

  it("dismisses Add images by Escape or outside interaction and restores its trigger", async () => {
    render(<StudioScreen />);

    const trigger = screen.getByRole("button", { name: /^add images$/i });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("button", { name: /upload from device/i })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());

    fireEvent.click(trigger);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      fireEvent.pointerDown(document.body);
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: /upload from device/i })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("wraps focus in saved references and restores Add images focus after dismissal", async () => {
    render(<StudioScreen />);

    const trigger = screen.getByRole("button", { name: /^add images$/i });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: /select saved references/i }));
    const dialog = screen.getByRole("dialog", { name: /saved references/i });
    const close = screen.getByRole("button", { name: /close saved references/i });
    const attach = screen.getByRole("button", { name: /attach image to this prompt/i });

    attach.focus();
    fireEvent.keyDown(attach, { key: "Tab" });
    await waitFor(() => expect(close).toHaveFocus());
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    await waitFor(() => expect(attach).toHaveFocus());
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("shows only files actually chosen by the user", () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^add images$/i }));
    const input = screen.getByLabelText(/choose reference image files/i);
    expect(screen.queryByText(/reference-preview/i)).not.toBeInTheDocument();

    const file = new File(["selected-by-user"], "night-drive.png", {
      type: "image/png",
    });
    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByText("night-drive.png")).toBeInTheDocument();
    expect(screen.getByText(/1 selected reference/i)).toBeInTheDocument();
  });

  it("wraps focus in Context and restores its trigger after dismissal", async () => {
    render(<StudioScreen />);

    const contextTrigger = screen.getByRole("button", { name: /^context$/i });
    fireEvent.click(contextTrigger);
    const sheet = screen.getByRole("dialog", { name: /context/i });
    expect(sheet).toHaveAttribute("data-side", "right");
    const closeContext = screen.getByRole("button", { name: /close context/i });
    const lastContextField = screen.getByLabelText(/visual direction/i);
    lastContextField.focus();
    fireEvent.keyDown(lastContextField, { key: "Tab" });
    await waitFor(() => expect(closeContext).toHaveFocus());
    fireEvent.keyDown(closeContext, { key: "Tab", shiftKey: true });
    await waitFor(() => expect(lastContextField).toHaveFocus());
    expect(sheet).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(contextTrigger).toHaveFocus());
  });

  it("supports reversible session-only collection creation and wraps modal focus", async () => {
    render(<StudioScreen />);

    const elementsTrigger = screen.getByRole("button", { name: /^elements$/i });
    fireEvent.click(elementsTrigger);
    const dialog = screen.getByRole("dialog", { name: /element collections/i });
    expect(screen.getByText(/no element collections yet/i)).toBeInTheDocument();
    const create = screen.getByRole("button", { name: /create collection/i });
    expect(create).toBeInTheDocument();
    fireEvent.click(create);
    const name = screen.getByRole("textbox", { name: /collection name/i });
    const confirm = screen.getByRole("button", { name: /^create$/i });
    expect(confirm).toBeDisabled();
    fireEvent.change(name, { target: { value: "Campaign cars" } });
    expect(confirm).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.getByText(/no element collections yet/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /create collection/i }));
    fireEvent.change(screen.getByRole("textbox", { name: /collection name/i }), {
      target: { value: "Campaign cars" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^create$/i }));
    expect(screen.getByText("Campaign cars")).toBeInTheDocument();
    expect(screen.getByText(/session only.*not saved/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /remove campaign cars/i }));
    expect(screen.getByText(/no element collections yet/i)).toBeInTheDocument();

    const close = screen.getByRole("button", { name: /close element collections/i });
    const createAgain = screen.getByRole("button", { name: /create collection/i });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    await waitFor(() => expect(createAgain).toHaveFocus());
    fireEvent.keyDown(createAgain, { key: "Tab", shiftKey: true });
    await waitFor(() => expect(close).toHaveFocus());
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(elementsTrigger).toHaveFocus());
  });

  it("rejects normalized duplicate collection names without creating duplicate keys", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      render(<StudioScreen />);
      fireEvent.click(screen.getByRole("button", { name: /^elements$/i }));
      fireEvent.click(screen.getByRole("button", { name: /create collection/i }));
      fireEvent.change(screen.getByRole("textbox", { name: /collection name/i }), {
        target: { value: "Campaign cars" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^create$/i }));

      fireEvent.click(screen.getByRole("button", { name: /create collection/i }));
      fireEvent.change(screen.getByRole("textbox", { name: /collection name/i }), {
        target: { value: " campaign CARS " },
      });

      expect(screen.getByRole("button", { name: /^create$/i })).toBeDisabled();
      expect(screen.getByRole("alert")).toHaveTextContent(
        /a collection with this name already exists in this session/i,
      );
      fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));

      expect(screen.getAllByText("Campaign cars", { selector: "span" })).toHaveLength(1);
      expect(screen.getAllByRole("button", { name: /remove campaign cars/i })).toHaveLength(1);
      expect(
        consoleError.mock.calls.some(([message]) =>
          typeof message === "string" && /same key|unique.*key/i.test(message),
        ),
      ).toBe(false);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("states quota and privacy implications without claiming a provider", () => {
    render(<StudioScreen />);

    expect(screen.getByText(/preparation stays on this device/i)).toBeInTheDocument();
    expect(screen.getByText(/chosen provider's quota/i)).toBeInTheDocument();
  });
});
