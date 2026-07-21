import {
  FinalPromptMismatchError,
  assertPreparedPrompt,
  composeFinalPrompt,
} from "./final-prompt";

describe("composeFinalPrompt", () => {
  it("creates a stable SHA-256 snapshot for the exact provider-bound text", async () => {
    const snapshot = await composeFinalPrompt({
      sourceText: "hello",
      providerBoundText: "hello",
    });

    expect(snapshot).toMatchObject({
      sourceText: "hello",
      providerBoundText: "hello",
      sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    });
    expect(Number.isNaN(Date.parse(snapshot.createdAt))).toBe(false);
  });

  it("preserves a provider wrapper separately from the user-authored source", async () => {
    const snapshot = await composeFinalPrompt({
      sourceText: "a graphite studio",
      providerBoundText: "Create an image of: a graphite studio",
    });

    expect(snapshot.sourceText).toBe("a graphite studio");
    expect(snapshot.providerBoundText).toBe(
      "Create an image of: a graphite studio",
    );
  });
});

describe("assertPreparedPrompt", () => {
  it("accepts the exact text represented by the prepared snapshot", async () => {
    const snapshot = await composeFinalPrompt({
      sourceText: "hello",
      providerBoundText: "hello",
    });

    await expect(assertPreparedPrompt(snapshot, "hello")).resolves.toBeUndefined();
  });

  it("rejects submitted text that differs from the prepared snapshot", async () => {
    const snapshot = await composeFinalPrompt({
      sourceText: "hello",
      providerBoundText: "hello",
    });

    await expect(assertPreparedPrompt(snapshot, "hello ")).rejects.toBeInstanceOf(
      FinalPromptMismatchError,
    );
  });
});
