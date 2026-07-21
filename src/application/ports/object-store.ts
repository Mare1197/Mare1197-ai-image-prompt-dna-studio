export interface ObjectStorePutRequest {
  bytes: Uint8Array;
  extension: string;
  mimeType: string;
}

export interface StoredObject {
  sha256: string;
  objectKey: string;
  mimeType: string;
  byteLength: number;
}

export interface ObjectStore {
  put(request: ObjectStorePutRequest): Promise<StoredObject>;
  get(objectKey: string): Promise<Uint8Array | null>;
}
