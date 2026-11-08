import type { ComposerAttachment as Attachment } from "@/chat/composer/editor/composer-state";
import { AttachmentCover } from "@/components/chat/composer/attachments/attachment-cover";
import { AttachmentRemove } from "@/components/chat/composer/attachments/attachment-remove";
import { FileCard } from "@/components/chat/composer/attachments/file-card";
import { MediaTile } from "@/components/chat/composer/attachments/media-tile";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

export function ComposerAttachment({
  attachment,
  onOpen,
}: {
  readonly attachment: Attachment;
  readonly onOpen: () => void;
}) {
  const { actions, meta } = useComposer();
  const remove = () => actions.removeAttachment(attachment.id);
  const retry = () => actions.retryAttachment(attachment);
  const Tile = attachment.preview._tag === "None" ? FileCard : MediaTile;
  return (
    <Tile attachment={attachment} onRetry={retry}>
      <AttachmentCover
        attachment={attachment}
        onLeave={() => meta.editor.ref.current?.focus()}
        onOpen={onOpen}
        onRemove={remove}
      />
      <AttachmentRemove name={attachment.name} onRemove={remove} />
    </Tile>
  );
}
