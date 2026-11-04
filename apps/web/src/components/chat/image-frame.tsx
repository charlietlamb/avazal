import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { fileLinkAttributes } from "@/chat/file-links";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";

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
  readonly onOpen?: () => void;
  readonly style?: CSSProperties;
}) {
  const href = useFileHref()(file, "full");
  return (
    <div
      className={cn(
        MEDIA_FRAME,
        "shrink-0 bg-raised has-[a:focus-visible,button:focus-visible]:ring-2 has-[a:focus-visible,button:focus-visible]:ring-ring/30",
        className
      )}
      style={style}
    >
      <FileImage
        file={file}
        fit={fit}
        overlay={
          onOpen === undefined ? (
            <a
              aria-label={`Open ${file.title ?? file.name}`}
              className="absolute inset-0 outline-none"
              href={href ?? undefined}
              {...fileLinkAttributes("open", file.name)}
            />
          ) : (
            <button
              aria-label={`Open ${file.title ?? file.name}`}
              className="absolute inset-0 outline-none"
              onClick={onOpen}
              type="button"
            />
          )
        }
        retry
        variant="thumb"
      />
      {children}
    </div>
  );
}
