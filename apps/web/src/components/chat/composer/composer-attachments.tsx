import type { UploadState } from "@/chat/composer/composer-state";
import { useComposer } from "@/components/chat/composer/composer-context";
import { AttachmentChips } from "@/components/mail/attachment-chips";
import type { AttachmentChip } from "@/mail/compose-attachments";

const chipState = (state: UploadState): AttachmentChip["state"] => {
  switch (state._tag) {
    case "Uploading":
      return state;
    case "Failed":
      return { _tag: "Failed", message: state.reason };
    default:
      return { _tag: "Ready" };
  }
};

export function ComposerAttachments() {
  const { actions, state } = useComposer();
  const { attachments } = state;
  if (attachments.length === 0) {
    return null;
  }
  return (
    <AttachmentChips
      chips={attachments.map((attachment) => ({
        id: attachment.id,
        filename: attachment.name,
        size: attachment.size,
        state: chipState(attachment.state),
      }))}
      className="px-2 pb-1.5"
      onRemove={(chip) => actions.removeAttachment(chip.id)}
      onRetry={(chip) => {
        const attachment = attachments.find((item) => item.id === chip.id);
        if (attachment !== undefined) {
          actions.retryAttachment(attachment);
        }
      }}
    />
  );
}
