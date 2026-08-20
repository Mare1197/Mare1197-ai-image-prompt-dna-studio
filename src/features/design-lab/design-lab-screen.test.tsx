import { render, screen } from "@testing-library/react";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { DesignLabScreen } from "./design-lab-screen";

describe("UI design showcase", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("documents desktop, narrow, interaction, and theme states", () => {
    render(<DesignLabScreen />);

    expect(
      screen.getByRole("heading", { name: /workspace design showcase/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /desktop workspace anatomy/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /narrow and touch layout/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /interaction-state language/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /theme and motion matrix/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open studio/i })).toHaveAttribute(
      "href",
      "/studio",
    );
    expect(screen.getByRole("link", { name: /open banks/i })).toHaveAttribute(
      "href",
      "/banks",
    );
  });
});
