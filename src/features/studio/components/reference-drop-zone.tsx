"use client";

import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ReferenceDropZoneProps {
  onFilesDropped: (files: readonly File[]) => void | Promise<void>;
}

function carriesFiles(event: DragEvent): boolean {
  return (
    Array.from(event.dataTransfer?.types ?? []).includes("Files") ||
    (event.dataTransfer?.files.length ?? 0) > 0
  );
}

export function ReferenceDropZone({
  onFilesDropped,
}: ReferenceDropZoneProps) {
  const [active, setActive] = useState(false);
  const onFilesDroppedRef = useRef(onFilesDropped);

  useEffect(() => {
    onFilesDroppedRef.current = onFilesDropped;
  }, [onFilesDropped]);

  useEffect(() => {
    const handleDragEnter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setActive(true);
    };
    const handleDragOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setActive(true);
    };
    const handleDragLeave = (event: DragEvent) => {
      if (event.relatedTarget !== null) return;
      setActive(false);
    };
    const handleDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      const files = Array.from(event.dataTransfer?.files ?? []);
      setActive(false);
      if (files.length > 0) void onFilesDroppedRef.current(files);
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, []);

  return active ? (
    <div
      aria-label="Drop reference images"
      aria-live="polite"
      className="studio-drop-overlay"
      role="status"
    >
      <div className="studio-drop-target">
        <span className="studio-drop-icon" aria-hidden="true">
          <ImagePlus size={28} />
        </span>
        <strong>Drop reference images anywhere</strong>
        <span>PNG, JPEG, WebP or GIF · multiple files welcome</span>
      </div>
    </div>
  ) : null;
}
