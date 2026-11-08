import type { Conversation } from "@avazal/schema/chat/chat";
import { Notice } from "@avazal/ui/components/notice/notice";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { ArchiveIcon } from "@/components/chat/chat-icons";

export function ArchivedNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <Notice variant="card">
      <Notice.Icon render={<ArchiveIcon />} />
      <Notice.Body>
        <Notice.Title>
          #{conversation.name ?? "channel"} was archived
        </Notice.Title>
        <Notice.Text>You can read and search it. Nobody can post.</Notice.Text>
      </Notice.Body>
      <Notice.Action
        onClick={() => openChannelDialog({ kind: "unarchive", conversation })}
      >
        Unarchive
      </Notice.Action>
    </Notice>
  );
}
