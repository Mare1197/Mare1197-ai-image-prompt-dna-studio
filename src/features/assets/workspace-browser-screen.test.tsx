import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import { createProject } from "./local-assets";
import { WorkspaceBrowserScreen } from "./workspace-browser-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("WorkspaceBrowserScreen", () => {
  beforeEach(async () => {
    const { database } = getLocalRuntime();
    await database.delete();
    await database.open();
  });

  it("opens versioned details and confirms reversible archive actions", async () => {
    await createProject("Launch campaign", "Product visuals");
    render(<WorkspaceBrowserScreen mode="projects" />);

    expect(await screen.findByText("Launch campaign")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));

    expect(
      await screen.findByRole("dialog", { name: "Launch campaign" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 immutable revisions")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByText("Archive this asset?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm archive" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument(),
    );
    expect(screen.getByText("2 immutable revisions")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() =>
      expect(screen.getByText("3 immutable revisions")).toBeInTheDocument(),
    );
  });
});
