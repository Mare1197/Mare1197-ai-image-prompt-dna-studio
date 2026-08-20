import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StudioScreen } from "./studio-screen";
import { useStudioStore } from "./studio-store";
import type { ProviderEndpoint } from "@/domain/generations/types";

const endpoint = {
  id: "chatgpt-images",
  providerId: "chatgpt-images",
  providerName: "ChatGPT Images",
  modelId: "gpt-image-2",
  label: "ChatGPT Images",
  quotaClass: "monthly-credit",
  health: "live",
  enabled: true,
  disabledReason: null,
  verifiedAt: "2026-07-28T00:00:00.000Z",
} as ProviderEndpoint;

describe("StudioScreen", () => {
  beforeEach(() => {
    useStudioStore.setState({
      context: { projectIntent: "", visualDirection: "" },
      focusMode: false,
      openLayer: null,
      preferredEndpointId: null,
      preparedIntent: null,
      preset: "landscape",
      prompt: "",
      references: [],
      selectedEndpoint: null,
      viewMode: "create",
    });
  });

  it("renders the prompt-centered studio foundation", () => {
    render(<StudioScreen />);

    expect(screen.getByRole("main", { name: /studio/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
    expect(screen.getByText(/a calm place to build your next image/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /describe what you want to create/i })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /prompt controls/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^generate$/i })).toBeDisabled();
  });

  it("requires a review dialog before a hosted generation can run", async () => {
    useStudioStore.setState({
      selectedEndpoint: endpoint,
      preferredEndpointId: endpoint.id,
    });
    render(<StudioScreen />);

    fireEvent.change(
      screen.getByRole("textbox", {
        name: /describe what you want to create/i,
      }),
      { target: { value: "A calm graphite observatory" } },
    );
    fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));

    const dialog = await screen.findByRole("dialog", {
      name: /generate with this exact prompt/i,
    });
    expect(dialog).toHaveTextContent("A calm graphite observatory");
    expect(dialog).toHaveTextContent("gpt-image-2");
    expect(
      screen.getByRole("button", { name: /generate image/i }),
    ).toBeEnabled();
  });

  it("opens local storage health and recovery controls", async () => {
    render(<StudioScreen />);

    fireEvent.click(screen.getByRole("button", { name: /^storage$/i }));

    expect(
      await screen.findByRole("dialog", { name: /storage & recovery/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /export full backup/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /import backup safely/i }),
    ).toBeInTheDocument();
  });

  it("submits only the reviewed active CLEAN_RENDER_PROMPT contract", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "ChatGPT Images is not connected",
          code: "provider-not-connected",
          promptOnly: true,
        }),
        {
          status: 503,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    try {
      useStudioStore.setState({
        selectedEndpoint: endpoint,
        preferredEndpointId: endpoint.id,
      });
      render(<StudioScreen />);
      fireEvent.change(
        screen.getByRole("textbox", {
          name: /describe what you want to create/i,
        }),
        { target: { value: "A red coupe in rain" } },
      );
      fireEvent.click(screen.getByRole("button", { name: /^generate$/i }));
      fireEvent.click(
        await screen.findByRole("button", { name: /generate image/i }),
      );
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

      const [, init] = fetchMock.mock.calls[0];
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body).toMatchObject({
        providerId: "chatgpt-images",
        presetSize: "landscape",
        outputCount: 1,
        references: [],
        confirmed: true,
        activeComposition: {
          kind: "CLEAN_RENDER_PROMPT",
          cleanRenderPrompt: body.reviewedPrompt,
        },
      });
      expect(body.promptSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(body).not.toHaveProperty("sourcePrompt");
      expect(body).not.toHaveProperty("providerBoundPrompt");
      expect(body).not.toHaveProperty("endpointId");
    } finally {
      fetchMock.mockRestore();
    }
  });
});
