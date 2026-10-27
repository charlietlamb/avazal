import type { Conversation } from "@avazal/schema/chat";
import { Notice } from "@avazal/ui/components/notice";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { ArchiveIcon } from "@/components/chat/chat-icons";

export function ArchivedNotice({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <Notice variant="card">
      <Notice.Icon render={<ArchiveIcon />} />
      <Notice.Text>
        <Notice.Title>
          #{conversation.name ?? "channel"} was archived
        </Notice.Title>
        <Notice.Detail>
          You can read and search it. Nobody can post.
        </Notice.Detail>
      </Notice.Text>
      <Notice.Action
        onClick={() => openChannelDialog({ kind: "unarchive", conversation })}
      >
        Unarchive
      </Notice.Action>
    </Notice>
  );
}
