import type { NamedPresetSize } from "../../shared-types/src";
import type { PromptComposition } from "../../prompt-composer/src";

export type ImageProviderId = "chatgpt-images" | "nano-banana-pro";

export interface ProviderReferenceInput {
  id: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface ProviderPrepareInput {
  composition: PromptComposition;
  presetSize: NamedPresetSize;
  outputCount: number;
  references: readonly ProviderReferenceInput[];
}

export interface PreparedProviderRequest {
  providerId: ImageProviderId;
  modelId: string;
  cleanRenderPrompt: string;
  presetSize: NamedPresetSize;
  outputCount: number;
  referenceIds: string[];
  payload: Record<string, unknown>;
}

export interface ProviderOutput {
  mimeType: string;
  bytes: Uint8Array;
}

export interface ProviderTransport {
  send(
    request: PreparedProviderRequest,
    signal: AbortSignal,
  ): Promise<ProviderOutput[]>;
}

export interface ImageProviderAdapter {
  readonly id: ImageProviderId;
  readonly modelId: string;
  prepare(input: ProviderPrepareInput): PreparedProviderRequest;
  submit(
    prepared: PreparedProviderRequest,
    transport: ProviderTransport,
    signal: AbortSignal,
  ): Promise<ProviderOutput[]>;
}

export interface ProviderConnectionState {
  providerId: ImageProviderId;
  connected: boolean;
  label: string;
  disabledReason: string | null;
}

export interface ProviderCatalog {
  promptOnly: boolean;
  providers: ProviderConnectionState[];
}

