import { render, screen } from "@testing-library/react";
import { FinalPromptPreview } from "@/features/studio/components/final-prompt-preview";

describe("untrusted prompt rendering", () => {
  it("renders malicious-looking user text literally without creating executable nodes", () => {
    const marker = "__phase20UnsafeRender";
    const payload =
      `<script>window.${marker}="script"</script>` +
      `<img src=x onerror="window.${marker}='image'">`;
    const browserWindow = window as typeof window & Record<string, unknown>;

    delete browserWindow[marker];

    const { container } = render(
      <FinalPromptPreview providerBoundPrompt={payload} />,
    );

    expect(screen.getByLabelText("Exact generation prompt")).toHaveTextContent(
      payload,
    );
    expect(container.querySelector("script")).not.toBeInTheDocument();
    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(browserWindow[marker]).toBeUndefined();
  });
});
