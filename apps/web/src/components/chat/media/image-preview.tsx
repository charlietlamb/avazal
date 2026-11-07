import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

/* The tiny preview arrives inline with the message, so it paints in the same frame as the row while the real image downloads. */
export function ImagePreview({
  fallback = null,
  file,
  fit,
}: {
  readonly fallback?: ReactNode;
  readonly file: ChatFile;
  readonly fit: "cover" | "contain";
}) {
  if (file.preview === undefined || file.preview === null) {
    return fallback;
  }
  return (
    <img
      alt=""
      aria-hidden
      className={cn(
        "absolute inset-0 size-full scale-110 blur-md",
        fit === "cover" ? "object-cover" : "object-contain"
      )}
      data-image-preview=""
      decoding="sync"
      height={file.imageSize?.height}
      src={file.preview}
      width={file.imageSize?.width}
    />
  );
}
