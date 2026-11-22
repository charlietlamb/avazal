import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { fileTitle, inlineImageVariant } from "@/chat/media/file-kinds";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { FileImage } from "@/components/chat/surfaces/file-image";

export function ImageFrame({
  children = null,
  className,
  file,
  fit,
  onOpen,
  style,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly file: ChatFile;
  readonly fit: "cover" | "contain";
  readonly onOpen: () => void;
  readonly style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        MEDIA_FRAME,
        "shrink-0 bg-raised has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring/30",
        className
      )}
      data-media-tile={file.id}
      style={style}
    >
      <FileImage
        file={file}
        fit={fit}
        overlay={
          <button
            aria-label={`Open ${fileTitle(file)}`}
            className="absolute inset-0 outline-none"
            onClick={onOpen}
            type="button"
          />
        }
        preview
        retry
        variant={inlineImageVariant(file)}
      />
      {children}
    </div>
  );
}
