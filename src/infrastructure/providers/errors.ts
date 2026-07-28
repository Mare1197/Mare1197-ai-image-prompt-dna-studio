import type { GenerationError, NamedPresetSize } from "@/domain/generations/types";

export type ProviderFailureKind = "schema" | "unsafe-response";

export class ProviderRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly kind?: ProviderFailureKind,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ProviderRequestError";
  }
}

export const PRESET_DIMENSIONS: Record<
  NamedPresetSize,
  Readonly<{ width: number; height: number }>
> = Object.freeze({
  square: Object.freeze({ width: 1024, height: 1024 }),
  portrait: Object.freeze({ width: 896, height: 1120 }),
  story: Object.freeze({ width: 768, height: 1360 }),
  landscape: Object.freeze({ width: 1024, height: 576 }),
});

export function normalizeProviderError(error: unknown): GenerationError {
  if (isAbortError(error)) {
    return { code: "cancelled", message: "Generation was cancelled", retryable: true, cause: error };
  }

  const status = readStatus(error);
  const kind = error instanceof ProviderRequestError ? error.kind : undefined;
  if (kind === "schema") {
    return { code: "invalid-response", message: safeMessage(error), retryable: false, cause: error };
  }
  if (kind === "unsafe-response") {
    return { code: "unsafe-response", message: safeMessage(error), retryable: false, cause: error };
  }
  if (status === 401 || status === 403) {
    return { code: "authentication", message: "Hugging Face authentication failed", retryable: false, cause: error };
  }
  if (status === 402) {
    return { code: "insufficient-credit", message: "Hugging Face credit is unavailable", retryable: false, cause: error };
  }
  if (status === 429) {
    return { code: "rate-limit", message: "Provider quota or rate limit was reached", retryable: true, cause: error };
  }
  if (status !== undefined && status >= 500) {
    return { code: "provider-unavailable", message: "Hosted provider is unavailable", retryable: true, cause: error };
  }
  return { code: "unknown", message: safeMessage(error), retryable: false, cause: error };
}

export function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException("The operation was aborted", "AbortError");
  }
}

export async function sha256Hex(value: string | Uint8Array): Promise<string> {
  const input = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Buffer.from(digest).toString("hex");
}

export function validateImageBytes(
  bytes: Uint8Array,
  mimeType: string,
): { width: number; height: number } {
  if (bytes.byteLength === 0 || bytes.byteLength > 25 * 1024 * 1024) {
    throw new ProviderRequestError(
      "Provider image is empty or exceeds the 25 MB safety limit",
      undefined,
      "unsafe-response",
    );
  }
  if (mimeType === "image/png") return readPngDimensions(bytes);
  if (mimeType === "image/jpeg") return readJpegDimensions(bytes);
  if (mimeType === "image/webp") return readWebpDimensions(bytes);
  throw new ProviderRequestError(
    `Unsupported provider image MIME type: ${mimeType || "missing"}`,
    undefined,
    "unsafe-response",
  );
}

function readPngDimensions(bytes: Uint8Array): { width: number; height: number } {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || !signature.every((byte, index) => bytes[index] === byte)) {
    throw unsafeImage();
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return validDimensions(view.getUint32(16), view.getUint32(20));
}

function readJpegDimensions(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw unsafeImage();
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + length + 2 > bytes.length) throw unsafeImage();
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return validDimensions(width, height);
    }
    offset += length + 2;
  }
  throw unsafeImage();
}

function readWebpDimensions(bytes: Uint8Array): { width: number; height: number } {
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.slice(start, start + length));
  if (bytes.length < 30 || ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WEBP") {
    throw unsafeImage();
  }
  const kind = ascii(12, 4);
  if (kind === "VP8X") {
    const width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
    const height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    return validDimensions(width, height);
  }
  throw unsafeImage();
}

function validDimensions(width: number, height: number): { width: number; height: number } {
  if (width <= 0 || height <= 0 || width > 16384 || height > 16384) throw unsafeImage();
  return { width, height };
}

function unsafeImage(): ProviderRequestError {
  return new ProviderRequestError(
    "Provider returned malformed or unsafe image bytes",
    undefined,
    "unsafe-response",
  );
}

function readStatus(error: unknown): number | undefined {
  if (error instanceof ProviderRequestError) return error.status;
  if (!error || typeof error !== "object") return undefined;
  if ("status" in error && typeof error.status === "number") return error.status;
  if ("httpResponse" in error && error.httpResponse && typeof error.httpResponse === "object" && "status" in error.httpResponse && typeof error.httpResponse.status === "number") {
    return error.httpResponse.status;
  }
  return undefined;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function safeMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown hosted provider failure";
}
