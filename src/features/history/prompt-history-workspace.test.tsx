import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InMemoryStudioStorage } from "../../../database";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { PromptHistoryWorkspace } from "./prompt-history-workspace";
import { StudioPromptHistoryWorkspaceSource } from "./prompt-history-source";
import { seedPromptHistory } from "./prompt-history-test-fixtures";

describe("Prompt history workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("loads a branch, exposes its parent diff, saves annotations, and exports JSON", async () => {
    const storage = new InMemoryStudioStorage();
    await seedPromptHistory(storage);
    const source = new StudioPromptHistoryWorkspaceSource(storage);
    render(<PromptHistoryWorkspace source={source} />);

    expect(
      await screen.findByRole("heading", { name: "Prompt history" }),
    ).toBeInTheDocument();
    const branchButton = await screen.findByRole("button", {
      name: /V1-Camera-1 Camera branch from V1/i,
    });
    fireEvent.click(branchButton);

    expect(
      await screen.findByRole("heading", { name: "Camera branch" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("table")).toHaveTextContent("/camera/angle"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Load active" }));
    await waitFor(() =>
      expect(screen.getByText("Active")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Favorite" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Favorited" }),
      ).toHaveAttribute("aria-pressed", "true"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Rate 5 stars" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Rate 5 stars" }),
      ).toHaveAttribute("aria-pressed", "true"),
    );

    fireEvent.change(screen.getByLabelText("Version title"), {
      target: { value: "Selected camera branch" },
    });
    fireEvent.change(screen.getByLabelText("Notes"), {
      target: { value: "Approved after comparison." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save title & notes" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Selected camera branch" }),
      ).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Export JSON" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Export prompt history",
    });
    expect(
      (within(dialog).getByLabelText("Prompt history JSON") as HTMLTextAreaElement)
        .value,
    ).toContain('"format": "prompt-dna-history"');
  });

  it("creates restore and duplicate records without removing their source version", async () => {
    const storage = new InMemoryStudioStorage();
    await seedPromptHistory(storage);
    const source = new StudioPromptHistoryWorkspaceSource(storage);
    render(<PromptHistoryWorkspace source={source} />);

    const branchButton = await screen.findByRole("button", {
      name: /V1-Camera-1 Camera branch from V1/i,
    });
    fireEvent.click(branchButton);
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(
      await screen.findByRole("heading", { name: "Restore V1-Camera-1" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(
      await screen.findByRole("heading", {
        name: /Copy of Restore V1-Camera-1/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /V1-Camera-1 Camera branch from V1/i,
      }),
    ).toBeInTheDocument();
  });
});
