import type { Conversation } from "@avazal/schema/chat";
import { Notice } from "@avazal/ui/components/notice";
import { LockIcon } from "@/components/chat/chat-icons";

export function RestrictedNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <Notice variant="card">
      <Notice.Icon render={<LockIcon />} />
      <Notice.Text>
        <Notice.Title>
          Only admins can post in #{conversation.name ?? "channel"}
        </Notice.Title>
        <Notice.Detail>You can still react and reply in threads.</Notice.Detail>
      </Notice.Text>
    </Notice>
  );
}
