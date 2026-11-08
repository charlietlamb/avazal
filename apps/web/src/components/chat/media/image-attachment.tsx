import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { sentPreview } from "@/chat/composer/sending/sent-previews";
import { fitBox } from "@/chat/media/file-kinds";
import { ImageFrame } from "@/components/chat/media/image-frame";

const MAX_BOX = { width: 420, height: 260 } as const;

export function ImageAttachment({
  file,
  onOpen,
}: {
  readonly file: ChatFile;
  readonly onOpen: () => void;
}) {
  const size = file.imageSize ?? sentPreview(file.id)?.imageSize ?? null;
  const box = size === null ? MAX_BOX : fitBox(size, MAX_BOX);
  return (
    <ImageFrame
      className="mt-0.5 max-w-full rounded-md"
      file={file}
      fit={size === null ? "contain" : "cover"}
      onOpen={onOpen}
      style={{ width: box.width, height: box.height }}
    />
  );
}
