import type { ContentRef } from "@/domain/assets/types";
import type {
  GenerationRunId,
  SubmittedGeneration,
  ValidatedRemoteOutput,
} from "./types";

const remoteOutput: ValidatedRemoteOutput = {
  kind: "remote-output",
  source: { kind: "url", url: "https://provider.example/output.png" },
  mimeType: "image/png",
  byteLength: null,
  width: 1,
  height: 1,
  providerSha256: null,
};

const submitted: SubmittedGeneration = {
  runId: "run-1" as GenerationRunId,
  remoteJobId: null,
  status: "storing",
  outputs: [remoteOutput],
};

const localContent: ContentRef = {
  sha256: "a".repeat(64),
  objectKey: `/objects/aa/${"a".repeat(64)}.png`,
  mimeType: "image/png",
  byteLength: 12,
};

const invalidSubmitted: SubmittedGeneration = {
  ...submitted,
  // @ts-expect-error remote provider outputs cannot be local OPFS content refs
  outputs: [localContent],
};

describe("generation output types", () => {
  it("keeps validated remote outputs separate from local content", () => {
    expect(submitted.outputs[0].kind).toBe("remote-output");
    expect("objectKey" in submitted.outputs[0]).toBe(false);
    expect(invalidSubmitted.status).toBe("storing");
  });
});
