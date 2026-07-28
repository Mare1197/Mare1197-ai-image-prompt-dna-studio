"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArchiveRestore,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  LoaderCircle,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getLocalRuntime } from "@/infrastructure/local/local-runtime";
import {
  readStorageHealth,
  requestPersistentStorage,
  type StorageHealth,
} from "@/infrastructure/local/storage-health";
import {
  createWorkspaceBackup,
  parseWorkspaceBackup,
  restoreWorkspaceBackup,
} from "@/infrastructure/local/workspace-backup";

interface StorageRecoveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StorageRecoveryDialog({
  open,
  onOpenChange,
}: StorageRecoveryDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [health, setHealth] = useState<StorageHealth | null>(null);
  const [assetCount, setAssetCount] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = async () => {
    const { database } = getLocalRuntime();
    const [nextHealth, nextCount] = await Promise.all([
      readStorageHealth(),
      database.assetHeads.count(),
    ]);
    setHealth(nextHealth);
    setAssetCount(nextCount);
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const runtime = getLocalRuntime();
    void Promise.all([
      readStorageHealth(),
      runtime.database.assetHeads.count(),
    ]).then(([nextHealth, nextCount]) => {
      if (cancelled) return;
      setHealth(nextHealth);
      setAssetCount(nextCount);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const exportBackup = async () => {
    setBusy("export");
    setMessage(null);
    try {
      const runtime = getLocalRuntime();
      const backup = await createWorkspaceBackup(
        runtime.database,
        runtime.objectStore,
      );
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `command-center-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage("Backup exported with metadata, lineage, and available images.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Backup export failed.");
    } finally {
      setBusy(null);
    }
  };

  const importBackup = async (file: File) => {
    setBusy("import");
    setMessage(null);
    try {
      const backup = parseWorkspaceBackup(await file.text());
      const runtime = getLocalRuntime();
      await restoreWorkspaceBackup(
        runtime.database,
        runtime.objectStore,
        backup,
        "merge",
      );
      await refresh();
      setMessage("Backup imported. Existing local work was kept.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Backup import failed.");
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const persistStorage = async () => {
    setBusy("persist");
    const granted = await requestPersistentStorage();
    await refresh();
    setMessage(
      granted
        ? "The browser will protect this workspace from routine storage cleanup."
        : "Persistent storage was not granted. Backups remain available.",
    );
    setBusy(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="storage-dialog">
        <div className="layer-header">
          <div>
            <p className="layer-kicker">Local-first workspace</p>
            <DialogTitle>Storage & recovery</DialogTitle>
            <DialogDescription>
              Your prompts, lineage, settings, and generated images stay in this
              browser unless you export a backup.
            </DialogDescription>
          </div>
          <span className="confirmation-icon" aria-hidden="true">
            <Database size={20} />
          </span>
        </div>

        <div className="storage-health-grid">
          <StorageMetric
            icon={<HardDrive size={17} />}
            label="Browser storage"
            value={
              health
                ? `${formatBytes(health.usage)} of ${formatBytes(health.quota)}`
                : "Checking…"
            }
          />
          <StorageMetric
            icon={<ShieldCheck size={17} />}
            label="Cleanup protection"
            value={health?.persisted ? "Protected" : "Standard"}
          />
          <StorageMetric
            icon={<ArchiveRestore size={17} />}
            label="Saved assets"
            value={String(assetCount)}
          />
          <StorageMetric
            icon={<CheckCircle2 size={17} />}
            label="Image storage"
            value={health?.opfsAvailable ? "OPFS + fallback" : "IndexedDB fallback"}
          />
        </div>

        <div className="storage-actions">
          <button
            className="storage-action"
            disabled={busy !== null}
            onClick={() => void exportBackup()}
            type="button"
          >
            {busy === "export" ? (
              <LoaderCircle className="spin" size={19} />
            ) : (
              <Download size={19} />
            )}
            <span>
              <strong>Export full backup</strong>
              <small>Create a portable JSON recovery file.</small>
            </span>
          </button>
          <button
            className="storage-action"
            disabled={busy !== null}
            onClick={() => inputRef.current?.click()}
            type="button"
          >
            {busy === "import" ? (
              <LoaderCircle className="spin" size={19} />
            ) : (
              <Upload size={19} />
            )}
            <span>
              <strong>Import backup safely</strong>
              <small>Merge a backup without clearing current work.</small>
            </span>
          </button>
          <input
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importBackup(file);
            }}
            ref={inputRef}
            type="file"
          />
        </div>

        {!health?.persisted ? (
          <button
            className="persist-storage"
            disabled={busy !== null}
            onClick={() => void persistStorage()}
            type="button"
          >
            <ShieldCheck size={16} />
            Ask browser to protect local data
          </button>
        ) : null}

        {message ? <p className="storage-message" role="status">{message}</p> : null}
      </DialogContent>
    </Dialog>
  );
}

function StorageMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="storage-metric">
      <span aria-hidden="true">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function formatBytes(value: number): string {
  if (!value) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unit = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  return `${(value / 1024 ** unit).toFixed(unit > 1 ? 1 : 0)} ${units[unit]}`;
}
