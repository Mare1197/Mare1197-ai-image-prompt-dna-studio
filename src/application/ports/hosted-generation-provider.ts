import type {
  EndpointInspection,
  GenerationError,
  GenerationIntent,
  GenerationProgress,
  PreparedGeneration,
  ProviderEndpoint,
  ProviderId,
  SubmittedGeneration,
  VerifiedPreparedSubmission,
} from "@/domain/generations/types";

export interface HostedGenerationProvider {
  readonly providerId: ProviderId;
  discover(signal: AbortSignal): Promise<ProviderEndpoint[]>;
  inspect(
    endpoint: ProviderEndpoint,
    signal: AbortSignal,
  ): Promise<EndpointInspection>;
  prepare(input: GenerationIntent): Promise<PreparedGeneration>;
  submit(
    prepared: VerifiedPreparedSubmission,
    signal: AbortSignal,
  ): Promise<SubmittedGeneration>;
  poll?(
    job: SubmittedGeneration,
    signal: AbortSignal,
  ): Promise<GenerationProgress>;
  cancel?(job: SubmittedGeneration, signal: AbortSignal): Promise<void>;
  normalizeError(error: unknown): GenerationError;
}

export interface SubmissionPromptPair {
  displayedText: string;
  providerBoundText: string;
}

export class SubmissionPromptMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SubmissionPromptMismatchError";
  }
}

export async function verifyPreparedSubmission(
  prepared: PreparedGeneration,
  prompts: SubmissionPromptPair,
): Promise<VerifiedPreparedSubmission> {
  if (prompts.displayedText !== prepared.exactDisplayedPrompt) {
    throw new SubmissionPromptMismatchError(
      "Displayed prompt changed after preparation",
    );
  }
  if (prompts.providerBoundText !== prepared.providerBoundPrompt) {
    throw new SubmissionPromptMismatchError(
      "Provider-bound prompt changed after preparation",
    );
  }
  if (prompts.displayedText !== prompts.providerBoundText) {
    throw new SubmissionPromptMismatchError(
      "Displayed prompt must equal the provider-bound prompt",
    );
  }

  const promptSha256 = await sha256(prompts.providerBoundText);
  if (promptSha256 !== prepared.exactDisplayedPromptSha256) {
    throw new SubmissionPromptMismatchError(
      "Prepared prompt hash does not match the verified prompt",
    );
  }

  return Object.freeze({ ...prepared }) as VerifiedPreparedSubmission;
}

export async function submitVerifiedGeneration(
  provider: HostedGenerationProvider,
  prepared: PreparedGeneration,
  prompts: SubmissionPromptPair,
  signal: AbortSignal,
): Promise<SubmittedGeneration> {
  if (provider.providerId !== prepared.endpoint.providerId) {
    throw new SubmissionPromptMismatchError(
      "Provider identity does not match the prepared endpoint",
    );
  }

  const verified = await verifyPreparedSubmission(prepared, prompts);
  return provider.submit(verified, signal);
}

async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
