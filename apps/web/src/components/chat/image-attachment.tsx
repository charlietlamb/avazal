import type { ChatFile } from "@avazal/schema/chat-message";
import { fitBox } from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";

const MAX_BOX = { width: 360, height: 240 } as const;

export function ImageAttachment({ file }: { readonly file: ChatFile }) {
  const href = useFileHref()(file, "full");
  const box =
    file.imageSize === null ? MAX_BOX : fitBox(file.imageSize, MAX_BOX);
  return (
    <a
      aria-label={`Open ${file.title ?? file.name}`}
      className="mt-0.5 block max-w-full overflow-hidden rounded-md bg-raised outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring/30"
      href={href ?? undefined}
      style={{ width: box.width, height: box.height }}
      {...fileLinkAttributes("open", file.name)}
    >
      <FileImage
        file={file}
        fit={file.imageSize === null ? "contain" : "cover"}
        variant="thumb"
      />
    </a>
  );
}
