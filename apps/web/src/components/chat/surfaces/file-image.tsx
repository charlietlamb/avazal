import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { FileVariant } from "@/chat/api/surfaces-api";
import { sentPreview } from "@/chat/composer/sending/sent-previews";
import { fileTitle } from "@/chat/media/file-kinds";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { ImagePreview } from "@/components/chat/media/image-preview";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { useImageLoad } from "@/components/chat/media/use-image-load";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useFileHref() {
  const backend = useSurfacesBackend();
  const { workspaceId } = useChatDirectory();
  return (file: ChatFile, variant: FileVariant) =>
    sentPreview(file.id)?.url ??
    (workspaceId === null
      ? null
      : backend.fileHref(workspaceId, file.id, variant));
}

export function FileImage({
  className,
  file,
  fit = "cover",
  overlay = null,
  preview = false,
  retry = false,
  variant,
}: {
  readonly className?: string;
  readonly file: ChatFile;
  readonly fit?: "cover" | "contain";
  readonly overlay?: ReactNode;
  readonly preview?: boolean;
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
  const blurred =
    preview && file.preview !== undefined && file.preview !== null;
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
      {blurred ? <ImagePreview file={file} fit={fit} /> : null}
      <img
        alt={fileTitle(file)}
        className={cn(
          "size-full",
          fit === "cover" ? "object-cover" : "object-contain",
          blurred
            ? "relative transition-opacity duration-200 ease-out motion-reduce:transition-none"
            : null,
          blurred && load.phase === "loading" ? "opacity-0" : null,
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
