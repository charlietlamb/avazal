import type { Conversation } from "@avazal/schema/chat/chat";
import { Notice } from "@avazal/ui/components/notice/notice";
import { LockIcon } from "@/components/chat/chat-icons";

export function RestrictedNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <Notice variant="card">
      <Notice.Icon render={<LockIcon />} />
      <Notice.Body>
        <Notice.Title>
          Only admins can post in #{conversation.name ?? "channel"}
        </Notice.Title>
        <Notice.Text>You can still react and reply in threads.</Notice.Text>
      </Notice.Body>
    </Notice>
  );
}
