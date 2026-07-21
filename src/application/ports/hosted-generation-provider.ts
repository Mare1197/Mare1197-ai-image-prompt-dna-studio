import type {
  EndpointInspection,
  GenerationError,
  GenerationIntent,
  GenerationProgress,
  PreparedGeneration,
  ProviderEndpoint,
  ProviderId,
  SubmittedGeneration,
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
    prepared: PreparedGeneration,
    signal: AbortSignal,
  ): Promise<SubmittedGeneration>;
  poll?(
    job: SubmittedGeneration,
    signal: AbortSignal,
  ): Promise<GenerationProgress>;
  cancel?(job: SubmittedGeneration, signal: AbortSignal): Promise<void>;
  normalizeError(error: unknown): GenerationError;
}
