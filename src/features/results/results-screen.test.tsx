import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import type {
  ResultsHistoryItem,
  ResultsSource,
} from "./results-source";
import { ResultsScreen } from "./results-screen";

const CREATED_AT = "2026-07-30T10:00:00.000Z";

describe("results workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("renders adaptive batch rows and persists preview size", async () => {
    const source = mockSource();
    render(<ResultsScreen source={source} />);

    expect(
      await screen.findByRole("heading", { name: "Results" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(4);
    const slider = screen.getByRole("slider", {
      name: /result preview size/i,
    });
    expect(slider).toHaveValue("180");

    fireEvent.change(slider, { target: { value: "252" } });

    await waitFor(() =>
      expect(source.savePreferences).toHaveBeenCalledWith({
        previewSize: 252,
        compareIds: [],
      }),
    );
    expect(screen.getByText("252px")).toBeInTheDocument();
    expect(document.querySelector(".results-grid")).toHaveAttribute(
      "data-column-count",
    );
  });

  it("loops enlarged results with arrow keys and closes on Escape", async () => {
    render(<ResultsScreen source={mockSource()} />);
    await screen.findByText("Red coupe");

    fireEvent.click(
      screen.getByRole("button", { name: /enlarge red coupe/i }),
    );
    expect(
      screen.getByRole("dialog", { name: "Red coupe" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(
      screen.getByRole("dialog", { name: "White coupe" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(
      screen.getByRole("dialog", { name: "Red coupe" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("opens comparison only for an explicit two-or-four selection and shows prompt diffs", async () => {
    render(<ResultsScreen source={mockSource()} />);
    await screen.findByText("Red coupe");

    const compareButton = screen.getByRole("button", {
      name: /^compare\s*$/i,
    });
    expect(compareButton).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", {
        name: /add red coupe to comparison/i,
      }),
    );
    expect(compareButton).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", {
        name: /add blue coupe to comparison/i,
      }),
    );
    expect(compareButton).toBeEnabled();

    fireEvent.click(compareButton);
    const dialog = screen.getByRole("dialog", {
      name: /compare 2 results/i,
    });
    expect(
      within(dialog).getByRole("heading", { name: /prompt diff/i }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Before")).toBeInTheDocument();
    expect(within(dialog).getByText("After")).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/no output is selected or ranked automatically/i);
  });

  it("persists manual review annotations and derived reference/preset actions", async () => {
    const source = mockSource();
    render(<ResultsScreen source={source} />);
    await screen.findByText("Red coupe");
    fireEvent.click(
      screen.getByRole("button", { name: /enlarge red coupe/i }),
    );
    const dialog = screen.getByRole("dialog", { name: "Red coupe" });

    fireEvent.click(
      within(dialog).getByRole("button", { name: /rate 5 of 5/i }),
    );
    await waitFor(() =>
      expect(source.annotate).toHaveBeenCalledWith(
        "result-1",
        expect.objectContaining({ rating: 5 }),
      ),
    );

    fireEvent.change(within(dialog).getByLabelText(/result notes/i), {
      target: { value: "Keep the low camera angle." },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /save notes/i }),
    );
    await waitFor(() =>
      expect(source.annotate).toHaveBeenCalledWith("result-1", {
        notes: "Keep the low camera angle.",
      }),
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: /save as reference/i }),
    );
    await waitFor(() =>
      expect(source.saveAsReference).toHaveBeenCalledWith(
        "result-1",
        "Red coupe reference",
      ),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /save as preset/i }),
    );
    await waitFor(() =>
      expect(source.saveAsPreset).toHaveBeenCalledWith(
        "result-1",
        "Red coupe preset",
      ),
    );
  });

  it("provides explicit batch actions without auto-selecting a winner", async () => {
    const source = mockSource();
    render(<ResultsScreen source={source} />);
    await screen.findByText("Red coupe");

    expect(screen.queryByText(/best result/i)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /favorite all/i }),
    );

    await waitFor(() => expect(source.annotate).toHaveBeenCalledTimes(4));
    expect(source.annotate).toHaveBeenNthCalledWith(1, "result-1", {
      favorite: true,
    });
  });
});

function mockSource(): ResultsSource {
  const items = new Map(
    [
      item("result-1", "Red coupe", "A cinematic red coupe at night."),
      item("result-2", "Blue coupe", "A cinematic blue coupe at night."),
      item("result-3", "Black coupe", "A black coupe in a daylight studio."),
      item("result-4", "White coupe", "A white coupe in soft rain."),
    ].map((value) => [value.id, value]),
  );
  return {
    load: vi.fn(async () => ({
      batches: [
        {
          id: "batch-1",
          itemIds: [...items.keys()],
          createdAt: CREATED_AT,
          items: [...items.values()],
        },
      ],
      preferences: { previewSize: 180, compareIds: [] },
    })),
    savePreferences: vi.fn(async (preferences) => preferences),
    annotate: vi.fn(async (id, changes) => {
      const current = items.get(id);
      if (!current) throw new Error("Missing result");
      const updated = { ...current, ...changes };
      items.set(id, updated);
      return updated;
    }),
    saveAsReference: vi.fn(async () => undefined),
    saveAsPreset: vi.fn(async () => undefined),
  };
}

function item(
  id: string,
  title: string,
  cleanRenderPrompt: string,
): ResultsHistoryItem {
  return {
    id,
    batchId: "batch-1",
    assetId: `asset-${id}`,
    assetVersionId: `asset-version-${id}`,
    promptVersionId: "prompt-1::V1" as ResultsHistoryItem["promptVersionId"],
    dnaId: "dna-1" as ResultsHistoryItem["dnaId"],
    cleanRenderPrompt,
    providerId: "chatgpt-images",
    modelId: "gpt-image-2",
    presetSize: "landscape",
    favorite: false,
    rating: null,
    notes: "",
    createdAt: CREATED_AT,
    title,
    width: 1536,
    height: 1024,
    imageUrl: `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#123"/></svg>`,
    )}`,
  };
}
