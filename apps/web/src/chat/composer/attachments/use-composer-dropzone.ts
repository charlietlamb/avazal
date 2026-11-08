import { useEffect, useState } from "react";

export function useComposerDropzone(
  enabled: boolean,
  onFiles: (files: readonly File[]) => void,
  expand: boolean
) {
  const [frame, ref] = useState<HTMLElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const target =
    (expand && frame?.closest<HTMLElement>("[data-chat-dropzone]")) || frame;

  useEffect(() => {
    if (!(enabled && target)) {
      return;
    }
    const over = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDragging(true);
      }
    };
    const leave = (event: DragEvent) => {
      if (
        !(
          event.relatedTarget instanceof Node &&
          target.contains(event.relatedTarget)
        )
      ) {
        setDragging(false);
      }
    };
    const reset = () => setDragging(false);
    const drop = (event: DragEvent) => {
      reset();
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
        event.stopPropagation();
        onFiles([...event.dataTransfer.files]);
      }
    };
    target.addEventListener("dragover", over);
    target.addEventListener("dragleave", leave);
    target.addEventListener("drop", drop);
    window.addEventListener("dragend", reset);
    window.addEventListener("blur", reset);
    return () => {
      target.removeEventListener("dragover", over);
      target.removeEventListener("dragleave", leave);
      target.removeEventListener("drop", drop);
      window.removeEventListener("dragend", reset);
      window.removeEventListener("blur", reset);
    };
  }, [enabled, onFiles, target]);

  return { dragging: enabled && dragging, ref, target };
}
