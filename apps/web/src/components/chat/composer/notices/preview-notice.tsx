import type { Conversation } from "@avazal/schema/chat/chat";
import { Notice } from "@avazal/ui/components/notice/notice";
import { HashIcon } from "@/components/chat/chat-icons";
import { useJoinChannel } from "@/components/chat/directory/channels/use-join-channel";

export function PreviewNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const join = useJoinChannel("toast");
  return (
    <Notice variant="card">
      <Notice.Icon render={<HashIcon />} />
      <Notice.Body>
        <Notice.Title>
          You haven't joined #{conversation.name ?? "channel"}
        </Notice.Title>
        <Notice.Text>
          You can read its history. Join to post, react and get new messages.
        </Notice.Text>
      </Notice.Body>
      <Notice.Action
        disabled={join.isPending}
        onClick={() => join.mutate(conversation.id)}
      >
        Join channel
      </Notice.Action>
    </Notice>
  );
}
