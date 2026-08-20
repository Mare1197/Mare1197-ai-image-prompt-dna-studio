import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { InMemoryStudioStorage } from "@studio/database";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import { WorkflowWorkspaceScreen } from "./workflow-workspace-screen";
import { createWorkflowWorkspaceSource } from "./workflow-workspace-source";

describe("workflow workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("creates and edits the fixed semantic workflow through an accessible ordered list", async () => {
    const source = createWorkflowWorkspaceSource(
      new InMemoryStudioStorage(),
    );
    render(<WorkflowWorkspaceScreen source={source} />);

    expect(
      await screen.findByRole("heading", {
        name: /create your first workflow/i,
      }),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("textbox", { name: /new workflow name/i }),
      { target: { value: "Editorial campaign" } },
    );
    fireEvent.click(screen.getByRole("button", { name: /^create$/i }));

    expect(
      await screen.findByRole("heading", { name: "Editorial campaign" }),
    ).toBeInTheDocument();
    const editor = screen.getByRole("list", {
      name: /editable workflow steps/i,
    });
    expect(within(editor).getAllByRole("listitem")).toHaveLength(5);
    expect(within(editor).getByText("Prompt")).toBeInTheDocument();
    expect(within(editor).getByText("References")).toBeInTheDocument();
    expect(within(editor).getByText("Context / Style")).toBeInTheDocument();
    expect(within(editor).getByText("Generate")).toBeInTheDocument();
    expect(within(editor).getByText("Results")).toBeInTheDocument();

    const referenceStep = within(editor)
      .getByText("References")
      .closest("li");
    expect(referenceStep).not.toBeNull();
    fireEvent.click(within(referenceStep!).getByRole("checkbox"));
    fireEvent.change(
      screen.getByRole("textbox", { name: /^workflow name$/i }),
      { target: { value: "Editorial campaign refined" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /save workflow/i }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Editorial campaign refined",
      }),
    ).toBeInTheDocument();
    await waitFor(async () => {
      const [stored] = await source.list();
      expect(
        stored.definition.nodes.find(
          (node) => node.kind === "references",
        )?.enabled,
      ).toBe(false);
    });
  });

  it("requires explicit generation approval on every run and never advances automatically", async () => {
    const source = createWorkflowWorkspaceSource(
      new InMemoryStudioStorage(),
    );
    await source.create("Approval workflow");
    render(<WorkflowWorkspaceScreen source={source} />);

    fireEvent.click(await screen.findByRole("button", { name: /^start$/i }));
    fireEvent.click(
      await screen.findByRole("button", { name: /complete prompt/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /complete references/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: /complete context \/ style/i,
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: /request generation approval/i,
      }),
    );

    expect(
      await screen.findByText("Approve the explicit generation action"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /complete results/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^approve$/i }));
    expect(
      await screen.findByRole("button", { name: /complete generate/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /complete generate/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /complete results/i }),
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /run again/i }),
    );
    for (const label of [
      /complete prompt/i,
      /complete references/i,
      /complete context \/ style/i,
    ]) {
      fireEvent.click(await screen.findByRole("button", { name: label }));
    }
    fireEvent.click(
      await screen.findByRole("button", {
        name: /request generation approval/i,
      }),
    );
    expect(
      await screen.findByRole("button", { name: /^approve$/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/generation action/i).length).toBeGreaterThan(1);
  });

  it("reviews proposal diffs and restores a selected snapshot with undo", async () => {
    const source = createWorkflowWorkspaceSource(
      new InMemoryStudioStorage(),
    );
    await source.create("Prompt to result");
    render(<WorkflowWorkspaceScreen source={source} />);

    fireEvent.change(
      await screen.findByRole("textbox", { name: /^workflow name$/i }),
      { target: { value: "Restorable edit" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /save workflow/i }),
    );
    expect(
      await screen.findByRole("heading", { name: "Restorable edit" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByText(/queue a prompt or dna proposal/i),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /review summary/i }),
      { target: { value: "Change only camera angle" } },
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /before value/i }),
      { target: { value: "low" } },
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /proposed value/i }),
      { target: { value: "overhead" } },
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /clean prompt before/i }),
      { target: { value: "Low camera." } },
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: /clean prompt proposed/i }),
      { target: { value: "Overhead camera." } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /queue for review/i }),
    );

    expect(
      await screen.findByText("Change only camera angle"),
    ).toBeInTheDocument();
    expect(screen.getByText("/camera/angle")).toBeInTheDocument();
    expect(screen.getByText("Low camera.")).toBeInTheDocument();
    expect(screen.getByText("Overhead camera.")).toBeInTheDocument();

    const restorePicker = screen.getByRole("combobox", {
      name: /restore a selected snapshot/i,
    });
    const [initialSnapshot] = within(restorePicker).getAllByRole("option");
    fireEvent.change(restorePicker, {
      target: { value: initialSnapshot.getAttribute("value") },
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: /restore selected snapshot/i,
      }),
    );
    expect(
      await screen.findByRole("heading", { name: "Prompt to result" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^undo$/i }));
    expect(
      await screen.findByRole("heading", { name: "Restorable edit" }),
    ).toBeInTheDocument();
  });
});
