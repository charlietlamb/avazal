import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { messageMedia } from "@/agents/message-media";
import { fileTitle } from "@/chat/media/file-kinds";
import { NewRunThumb } from "@/components/agents/new-run/new-run-thumb";
import { FileKindIcon } from "@/components/chat/files/file-kind-icon";

export function NewRunMedia({
  files,
}: {
  readonly files: readonly ChatFile[];
}) {
  const { file, images, more } = messageMedia(files);
  return (
    <>
      {images.length === 0 ? null : (
        <span className="flex shrink-0 items-center">
          {images.map((image) => (
            <NewRunThumb file={image} key={image.id} />
          ))}
        </span>
      )}
      {file === null ? null : (
        <span className="flex min-w-0 items-center gap-1 text-ink-muted">
          <FileKindIcon className="size-3.25" file={file} />
          <span className="truncate">{fileTitle(file)}</span>
        </span>
      )}
      {more > 0 ? (
        <span className="shrink-0 font-medium text-2xs text-ink-muted tabular-nums">
          +{more}
        </span>
      ) : null}
    </>
  );
}
