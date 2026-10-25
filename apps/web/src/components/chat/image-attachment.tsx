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
    <div
      className="relative mt-0.5 max-w-full overflow-hidden rounded-md bg-raised ring-1 ring-border has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring/30"
      style={{ width: box.width, height: box.height }}
    >
      <FileImage
        file={file}
        fit={file.imageSize === null ? "contain" : "cover"}
        overlay={
          <a
            aria-label={`Open ${file.title ?? file.name}`}
            className="absolute inset-0 outline-none"
            href={href ?? undefined}
            {...fileLinkAttributes("open", file.name)}
          />
        }
        retry
        variant="thumb"
      />
    </div>
  );
}
