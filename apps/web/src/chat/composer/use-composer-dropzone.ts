import { type DragEvent, useState } from "react";

const hasFiles = (event: DragEvent) =>
  [...event.dataTransfer.types].includes("Files");

export function useComposerDropzone(
  enabled: boolean,
  onFiles: (files: readonly File[]) => void
) {
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    dropzone: {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (enabled && hasFiles(event)) {
          event.preventDefault();
          setDragging(true);
        }
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        const into = event.relatedTarget;
        if (!(into instanceof Node && event.currentTarget.contains(into))) {
          setDragging(false);
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (enabled && hasFiles(event)) {
          event.preventDefault();
          setDragging(false);
          onFiles([...event.dataTransfer.files]);
        }
      },
    },
  };
}
