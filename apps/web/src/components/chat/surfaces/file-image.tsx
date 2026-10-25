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
  const src = useFileHref()(file, variant);
  const [failed, setFailed] = useState(false);
  if (src === null || failed) {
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
      onError={() => setFailed(true)}
      src={src}
      width={file.imageSize?.width}
    />
  );
}
