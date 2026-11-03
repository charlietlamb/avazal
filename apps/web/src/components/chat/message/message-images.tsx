import type { ChatFile } from "@avazal/schema/chat-message";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ImageGrid } from "@/components/chat/image-grid";

export function MessageImages({
  files,
}: {
  readonly files: readonly ChatFile[];
}) {
  const [only, ...rest] = files;
  if (only === undefined) {
    return null;
  }
  return rest.length === 0 ? (
    <ImageAttachment file={only} />
  ) : (
    <ImageGrid files={files} />
  );
}
