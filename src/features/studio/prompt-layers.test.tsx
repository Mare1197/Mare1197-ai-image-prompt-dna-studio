import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("shows an honest empty model popover and keeps only one anchored layer open", () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^model$/i }));
    expect(screen.getByText(/no verified models available yet/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /landscape \(16:9\)/i }));
    expect(screen.queryByText(/no verified models available yet/i)).not.toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: /preset size/i })).toBeInTheDocument();
  });

  it("dismisses anchored popovers with Escape or outside click and restores trigger focus", async () => {
    render(<StudioScreen />);

    const modelTrigger = screen.getByRole("button", { name: /^model$/i });
    fireEvent.click(modelTrigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText(/no verified models available yet/i)).not.toBeInTheDocument();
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

  it("starts Add images with upload/select choices and opens a searchable honest library modal", () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^add images$/i }));
    expect(screen.getByRole("button", { name: /upload from device/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /select saved references/i }));

    const dialog = screen.getByRole("dialog", { name: /saved references/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: /search saved references/i })).toBeInTheDocument();
    expect(screen.getByText(/no saved references yet/i)).toBeInTheDocument();
    expect(
      screen.getByText(/^upload an image you own to begin a searchable local reference library\.$/i),
    ).toBeInTheDocument();

    const modalFile = new File(["chosen-from-modal"], "studio-angle.png", {
      type: "image/png",
    });
    fireEvent.change(screen.getByLabelText(/choose reference image files/i), {
      target: { files: [modalFile] },
    });
    expect(screen.getByText("studio-angle.png")).toBeInTheDocument();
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

  it("opens Context as a right sheet and Elements as an honest modal with focus trapping", async () => {
    render(<StudioScreen />);

    const contextTrigger = screen.getByRole("button", { name: /^context$/i });
    fireEvent.click(contextTrigger);
    const sheet = screen.getByRole("dialog", { name: /context/i });
    expect(sheet).toHaveAttribute("data-side", "right");
    expect(screen.getByLabelText(/project intent/i)).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(contextTrigger).toHaveFocus());

    const elementsTrigger = screen.getByRole("button", { name: /^elements$/i });
    fireEvent.click(elementsTrigger);
    const dialog = screen.getByRole("dialog", { name: /element collections/i });
    expect(screen.getByText(/no element collections yet/i)).toBeInTheDocument();
    const create = screen.getByRole("button", { name: /create collection/i });
    expect(create).toBeInTheDocument();
    fireEvent.click(create);
    expect(screen.getByRole("textbox", { name: /collection name/i })).toBeInTheDocument();

    const close = screen.getByRole("button", { name: /close element collections/i });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(elementsTrigger).toHaveFocus());
  });

  it("states quota and privacy implications without claiming a provider", () => {
    render(<StudioScreen />);

    expect(screen.getByText(/preparation stays on this device/i)).toBeInTheDocument();
    expect(screen.getByText(/chosen provider's quota/i)).toBeInTheDocument();
  });
});
