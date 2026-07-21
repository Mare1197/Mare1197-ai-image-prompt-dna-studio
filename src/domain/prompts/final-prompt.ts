export interface PromptSource {
  sourceText: string;
  providerBoundText: string;
}

export interface FinalPromptSnapshot extends PromptSource {
  sha256: string;
  createdAt: string;
}

export class FinalPromptMismatchError extends Error {
  constructor() {
    super("Submitted prompt does not match the prepared final prompt");
    this.name = "FinalPromptMismatchError";
  }
}

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function composeFinalPrompt(
  source: PromptSource,
): Promise<FinalPromptSnapshot> {
  return {
    ...source,
    sha256: await sha256(source.providerBoundText),
    createdAt: new Date().toISOString(),
  };
}

export async function assertPreparedPrompt(
  snapshot: FinalPromptSnapshot,
  submittedText: string,
): Promise<void> {
  const submittedSha256 = await sha256(submittedText);

  if (
    submittedText !== snapshot.providerBoundText ||
    submittedSha256 !== snapshot.sha256
  ) {
    throw new FinalPromptMismatchError();
  }
}
