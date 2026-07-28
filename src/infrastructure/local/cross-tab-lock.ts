const CHANNEL_NAME = "ai-image-command-center";

export async function withWorkspaceWriteLock<T>(
  operation: () => Promise<T>,
): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    "locks" in navigator &&
    navigator.locks
  ) {
    return navigator.locks.request(
      "ai-image-command-center:workspace-write",
      { mode: "exclusive" },
      operation,
    );
  }

  return operation();
}

export function announceWorkspaceChange(type: string): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage({ type, occurredAt: new Date().toISOString() });
  channel.close();
}

export function subscribeToWorkspaceChanges(
  listener: (type: string) => void,
): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event) => {
    if (
      event.data &&
      typeof event.data === "object" &&
      typeof event.data.type === "string"
    ) {
      listener(event.data.type);
    }
  };
  return () => channel.close();
}
