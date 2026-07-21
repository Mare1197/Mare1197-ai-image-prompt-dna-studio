import { render, screen } from "@testing-library/react";
import { StudioScreen } from "./studio-screen";

describe("StudioScreen", () => {
  it("renders the prompt-centered studio foundation", () => {
    render(<StudioScreen />);

    expect(screen.getByRole("main", { name: /studio/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
    expect(screen.getByText(/ready for your first generation/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /describe what you want to create/i })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /prompt controls/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^generate$/i })).toBeInTheDocument();
  });
});
