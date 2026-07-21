import type { StoredObjectEvidence } from "@/domain/generations/types";

export interface ObjectStorePutRequest {
  bytes: Uint8Array;
  extension: string;
  mimeType: string;
}

export type StoredObject = StoredObjectEvidence;

export interface ObjectStore {
  put(request: ObjectStorePutRequest): Promise<StoredObjectEvidence>;
  get(objectKey: string): Promise<Uint8Array | null>;
}
