import {
  submitVerifiedGeneration,
  type HostedGenerationProvider,
} from "./hosted-generation-provider";
import type {
  GenerationRunId,
  PreparedGeneration,
  PreparedGenerationId,
  ProviderEndpointId,
  ProviderId,
  SubmittedGeneration,
} from "@/domain/generations/types";

const exactPrompt = "Create an image of: a calm graphite studio";
const exactPromptSha256 =
  "747111799424a16e8f6d2d78bcd8c6bea3f981c933b68a1253d3bdd105e1d555";

function preparedGeneration(): PreparedGeneration {
  return {
    id: "prepared-1" as PreparedGenerationId,
    endpoint: {
      id: "endpoint-1" as ProviderEndpointId,
      providerId: "provider-1" as ProviderId,
      modelId: "model-1",
      label: "Provider model",
      quotaClass: "monthly-credit",
      verifiedAt: "2026-07-22T00:00:00.000Z",
    },
    exactDisplayedPrompt: exactPrompt,
    exactDisplayedPromptSha256: exactPromptSha256,
    providerBoundPrompt: exactPrompt,
    normalizedControls: {
      presetSize: "landscape",
      outputCount: 1,
      references: [],
      variationStrength: null,
      safetyAcknowledged: true,
    },
    providerPayloadSha256: "provider-payload-sha",
    confirmation: { required: true, reasons: ["hosted generation"] },
    expiresAt: "2026-07-22T01:00:00.000Z",
  };
}

function recordingProvider(
  providerId = "provider-1" as ProviderId,
): {
  provider: HostedGenerationProvider;
  submissions: () => number;
} {
  let submissionCount = 0;
  const submitted: SubmittedGeneration = {
    runId: "run-1" as GenerationRunId,
    remoteJobId: null,
    status: "storing",
    outputs: [],
  };
  const provider: HostedGenerationProvider = {
    providerId,
    discover: async () => [],
    inspect: async (endpoint) => ({
      endpointId: endpoint.id,
      available: true,
      inspectedAt: "2026-07-22T00:00:00.000Z",
      message: null,
    }),
    prepare: async () => preparedGeneration(),
    submit: async () => {
      submissionCount += 1;
      return submitted;
    },
    normalizeError: (error) => ({
      code: "unknown",
      message: String(error),
      retryable: false,
    }),
  };

  return { provider, submissions: () => submissionCount };
}

async function unverifiedSubmissionDoesNotTypeCheck(
  provider: HostedGenerationProvider,
  prepared: PreparedGeneration,
): Promise<void> {
  // @ts-expect-error submit requires an opaque verified submission
  await provider.submit(prepared, new AbortController().signal);
}

void unverifiedSubmissionDoesNotTypeCheck;

function preparedPromptPairIsImmutable(prepared: PreparedGeneration): void {
  // @ts-expect-error prepared displayed text is immutable
  prepared.exactDisplayedPrompt = "changed";
  // @ts-expect-error prepared provider-bound text is immutable
  prepared.providerBoundPrompt = "changed";
}

void preparedPromptPairIsImmutable;

describe("submitVerifiedGeneration", () => {
  it("submits only after the displayed and provider-bound prompts verify", async () => {
    const { provider, submissions } = recordingProvider();

    await submitVerifiedGeneration(
      provider,
      preparedGeneration(),
      { displayedText: exactPrompt, providerBoundText: exactPrompt },
      new AbortController().signal,
    );

    expect(submissions()).toBe(1);
  });

  it("rejects changed displayed text before adapter submission", async () => {
    const { provider, submissions } = recordingProvider();

    await expect(
      submitVerifiedGeneration(
        provider,
        preparedGeneration(),
        { displayedText: `${exactPrompt} changed`, providerBoundText: exactPrompt },
        new AbortController().signal,
      ),
    ).rejects.toThrow(/displayed prompt/i);
    expect(submissions()).toBe(0);
  });

  it("rejects changed provider-bound text before adapter submission", async () => {
    const { provider, submissions } = recordingProvider();

    await expect(
      submitVerifiedGeneration(
        provider,
        preparedGeneration(),
        { displayedText: exactPrompt, providerBoundText: `${exactPrompt} changed` },
        new AbortController().signal,
      ),
    ).rejects.toThrow(/provider-bound prompt/i);
    expect(submissions()).toBe(0);
  });

  it("rejects a provider that does not own the prepared endpoint", async () => {
    const { provider, submissions } = recordingProvider(
      "provider-2" as ProviderId,
    );

    await expect(
      submitVerifiedGeneration(
        provider,
        preparedGeneration(),
        { displayedText: exactPrompt, providerBoundText: exactPrompt },
        new AbortController().signal,
      ),
    ).rejects.toThrow(/provider identity/i);
    expect(submissions()).toBe(0);
  });
});
