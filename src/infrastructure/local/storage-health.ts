export interface StorageHealth {
  available: boolean;
  persisted: boolean;
  opfsAvailable: boolean;
  usage: number;
  quota: number;
  usageRatio: number;
}

export async function readStorageHealth(): Promise<StorageHealth> {
  if (typeof navigator === "undefined" || !navigator.storage) {
    return {
      available: false,
      persisted: false,
      opfsAvailable: false,
      usage: 0,
      quota: 0,
      usageRatio: 0,
    };
  }

  const storage = navigator.storage as StorageManager & {
    getDirectory?: () => Promise<FileSystemDirectoryHandle>;
  };
  const [estimate, persisted] = await Promise.all([
    storage.estimate?.().catch(() => ({ usage: 0, quota: 0 })) ??
      Promise.resolve({ usage: 0, quota: 0 }),
    storage.persisted?.().catch(() => false) ?? Promise.resolve(false),
  ]);
  const usage = estimate.usage ?? 0;
  const quota = estimate.quota ?? 0;

  return {
    available: true,
    persisted,
    opfsAvailable: typeof storage.getDirectory === "function",
    usage,
    quota,
    usageRatio: quota > 0 ? usage / quota : 0,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  return navigator.storage.persist();
}
