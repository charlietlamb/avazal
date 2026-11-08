import { AttachmentRow } from "@/components/chat/composer/attachments/attachment-row";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

export function ComposerAttachments() {
  const { state } = useComposer();
  if (state.attachments.length === 0) {
    return null;
  }
  return <AttachmentRow attachments={state.attachments} />;
}
