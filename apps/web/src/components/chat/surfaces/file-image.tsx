import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type { FileVariant } from "@/chat/surfaces-api";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";

export function useFileHref() {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  return (file: ChatFile, variant: FileVariant) =>
    workspaceId === null
      ? null
      : backend.fileHref(workspaceId, file.id, variant);
}

export function FileImage({
  className,
  file,
  fit = "cover",
  variant,
}: {
  readonly className?: string;
  readonly file: ChatFile;
  readonly fit?: "cover" | "contain";
  readonly variant: FileVariant;
}) {
  const [shown, setShown] = useState<FileVariant | "failed">(variant);
  const src = useFileHref()(file, shown === "failed" ? variant : shown);
  if (src === null || shown === "failed") {
    return null;
  }
  return (
    <img
      alt={file.title ?? file.name}
      className={cn(
        "size-full",
        fit === "cover" ? "object-cover" : "object-contain",
        className
      )}
      decoding="async"
      height={file.imageSize?.height}
      loading="lazy"
      ref={(node) => {
        const fail = () => setShown(shown === "thumb" ? "full" : "failed");
        node?.addEventListener("error", fail);
        return () => node?.removeEventListener("error", fail);
      }}
      src={src}
      width={file.imageSize?.width}
    />
  );
}
