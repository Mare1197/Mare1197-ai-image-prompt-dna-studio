import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AppShell } from "@/components/layout/app-shell";
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  resetWorkspaceStoreForTests,
  useWorkspaceStore,
  WORKSPACE_PREFERENCES_KEY,
} from "./workspace-store";

describe("persistent workspace shell", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("provides compact navigation and keyboard-resizable contextual tools", async () => {
    render(
      <AppShell
        activeArea="Prompt Architect"
        contextPanel={<p>Contextual content</p>}
        contextPanelLabel="Prompt tools"
      >
        <main>Center workspace</main>
      </AppShell>,
    );

    expect(
      screen.getByRole("navigation", { name: /primary navigation/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /prompt architect/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("main")).toHaveTextContent("Center workspace");
    expect(
      screen.getByRole("complementary", { name: /prompt tools/i }),
    ).toHaveTextContent("Contextual content");

    fireEvent.keyDown(window, { key: "[", altKey: true });
    expect(
      screen.getByRole("button", { name: /collapse navigation/i }),
    ).toBeInTheDocument();

    const separator = screen.getByRole("separator", {
      name: /resize prompt tools/i,
    });
    expect(separator).toHaveAttribute(
      "aria-valuenow",
      String(DEFAULT_WORKSPACE_PREFERENCES.contextPanelWidth),
    );
    fireEvent.keyDown(separator, { key: "ArrowRight" });
    expect(separator).toHaveAttribute(
      "aria-valuenow",
      String(DEFAULT_WORKSPACE_PREFERENCES.contextPanelWidth + 16),
    );

    fireEvent.click(
      screen.getByRole("button", { name: /unpin prompt tools/i }),
    );
    expect(
      screen.getByRole("complementary", { name: /prompt tools/i }),
    ).toHaveAttribute("data-pinned", "false");
    expect(
      screen.queryByRole("separator", { name: /resize prompt tools/i }),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: /prompt tools/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("persists theme, reduced motion, dock, and panel layout preferences", async () => {
    render(
      <AppShell>
        <main>Workspace</main>
      </AppShell>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /open workspace settings/i }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /mage purple/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /reduce motion/i }));

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("mage");
      expect(document.documentElement.dataset.reducedMotion).toBe("true");
    });

    act(() => {
      useWorkspaceStore.getState().setDockCollapsed(true);
      useWorkspaceStore.getState().setDockHeight(402);
      useWorkspaceStore.getState().setContextPanelWidth(340);
      useWorkspaceStore.getState().setBankBrowserFilters({
        activeBank: "vehicle",
        query: "skyline",
        favoritesOnly: true,
      });
      useWorkspaceStore.getState().setHistoryBrowserFilters({
        view: "timeline",
        search: "cinematic",
        versionFilter: "branch",
        minimumRating: 4,
      });
      useWorkspaceStore.getState().setRouteScrollPosition("History", 640);
    });

    const persisted = JSON.parse(
      window.localStorage.getItem(WORKSPACE_PREFERENCES_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(persisted).toMatchObject({
      theme: "mage",
      reducedMotion: true,
      dockCollapsed: true,
      dockHeight: 402,
      contextPanelWidth: 340,
      bankBrowserFilters: {
        activeBank: "vehicle",
        query: "skyline",
        favoritesOnly: true,
      },
      historyBrowserFilters: {
        view: "timeline",
        search: "cinematic",
        versionFilter: "branch",
        minimumRating: 4,
      },
      routeScrollPositions: { History: 640 },
    });

    act(() => {
      resetWorkspaceStoreForTests();
      useWorkspaceStore.getState().hydrate();
    });
    expect(useWorkspaceStore.getState()).toMatchObject({
      theme: "mage",
      reducedMotion: true,
      dockCollapsed: true,
      dockHeight: 402,
      contextPanelWidth: 340,
      bankBrowserFilters: {
        activeBank: "vehicle",
        query: "skyline",
        favoritesOnly: true,
      },
      historyBrowserFilters: {
        view: "timeline",
        search: "cinematic",
        versionFilter: "branch",
        minimumRating: 4,
      },
      routeScrollPositions: { History: 640 },
    });
  });
});
