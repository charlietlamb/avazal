import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { fileTitle } from "@/chat/file-kinds";
import type { FileVariant } from "@/chat/surfaces-api";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { useMediaLoading } from "@/components/chat/media-loading";
import { useImageLoad } from "@/components/chat/use-image-load";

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
  overlay = null,
  retry = false,
  variant,
}: {
  readonly className?: string;
  readonly file: ChatFile;
  readonly fit?: "cover" | "contain";
  readonly overlay?: ReactNode;
  readonly retry?: boolean;
  readonly variant: FileVariant;
}) {
  const href = useFileHref();
  const sources = [
    href(file, variant),
    variant === "thumb" ? href(file, "full") : null,
  ].filter((source) => source !== null);
  const load = useImageLoad(sources);
  const loading = useMediaLoading();
  if (load.phase === "failed") {
    return (
      <ImageUnavailable
        name={fileTitle(file)}
        onRetry={retry ? load.retry : undefined}
      />
    );
  }
  return (
    <>
      <img
        alt={fileTitle(file)}
        className={cn(
          "size-full",
          fit === "cover" ? "object-cover" : "object-contain",
          className
        )}
        decoding="async"
        height={file.imageSize?.height}
        key={load.imageKey}
        loading={loading}
        width={file.imageSize?.width}
        {...load.image}
      />
      {overlay}
    </>
  );
}
