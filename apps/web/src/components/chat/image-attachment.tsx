import type { ChatFile } from "@avazal/schema/chat-message";
import { fitBox } from "@/chat/file-kinds";
import { ImageFrame } from "@/components/chat/image-frame";

const MAX_BOX = { width: 420, height: 260 } as const;

export function ImageAttachment({
  file,
  onOpen,
}: {
  readonly file: ChatFile;
  readonly onOpen: () => void;
}) {
  const box =
    file.imageSize === null ? MAX_BOX : fitBox(file.imageSize, MAX_BOX);
  return (
    <ImageFrame
      className="mt-0.5 max-w-full rounded-md"
      file={file}
      fit={file.imageSize === null ? "contain" : "cover"}
      onOpen={onOpen}
      style={{ width: box.width, height: box.height }}
    />
  );
}
