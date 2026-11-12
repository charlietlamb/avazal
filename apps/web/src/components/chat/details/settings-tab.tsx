import type { Conversation } from "@avazal/schema/chat/chat";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { postingLines } from "@/chat/channels/channel-admin";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { forbiddenReason, useOperation } from "@/chat/data/use-operation";
import { isChannel } from "@/chat/directory/chat-directory";
import { ArchiveIcon, TrashIcon } from "@/components/chat/chat-icons";
import { ACTION_ROW } from "@/components/chat/details/action-row-class";
import { HuddlesRow } from "@/components/chat/details/huddles-row";
import { LinkOutRow } from "@/components/chat/details/link-out-row";
import { MakePrivateRow } from "@/components/chat/details/make-private-row";
import { NameRow } from "@/components/chat/details/name-row";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SettingsTab({
  conversation,
  session,
}: {
  readonly conversation: Conversation;
  readonly session: SlackSession | null;
}) {
  const { capabilities } = useChatDirectory();
  const channel = isChannel(conversation);
  const postingBlocked = forbiddenReason(useOperation("postingPermissions"));
  const deleteBlocked = forbiddenReason(useOperation("deleteChannel"));
  const change = (
    <LinkOutLabel
      className="shrink-0 font-medium text-ink-muted text-xs [&_svg]:size-2.5 [&_svg]:text-ink-faint"
      prefix="Change in"
      to={conversation.id}
    />
  );
  return (
    <>
      <List density="ruled">
        {channel ? <NameRow conversation={conversation} /> : null}
        <List.Row>
          <List.Content>
            <List.Title>Posting permissions</List.Title>
            {postingLines(conversation).map((line) => (
              <List.Description key={line}>{line}</List.Description>
            ))}
          </List.Content>
          {postingBlocked === null ? (
            change
          ) : (
            <span className="shrink-0 text-ink-faint text-xs">
              {postingBlocked}
            </span>
          )}
        </List.Row>
        {channel && capabilities?.huddles ? (
          <HuddlesRow
            change={change}
            conversation={conversation}
            session={session}
          />
        ) : null}
      </List>
      {channel ? (
        <div className="flex flex-col pt-3 pb-4">
          {conversation.kind === "channel" ? (
            <MakePrivateRow conversation={conversation} />
          ) : null}
          {conversation.archived ? (
            <button
              className={cn(ACTION_ROW, "text-ink-body [&_svg]:text-icon")}
              onClick={() =>
                openChannelDialog({ kind: "unarchive", conversation })
              }
              type="button"
            >
              <ArchiveIcon />
              <span className="flex-1">Unarchive channel</span>
            </button>
          ) : (
            <button
              className={cn(ACTION_ROW, "text-destructive")}
              onClick={() =>
                openChannelDialog({ kind: "archive", conversation })
              }
              type="button"
            >
              <ArchiveIcon />
              <span className="flex-1">Archive channel for everyone</span>
            </button>
          )}
          <LinkOutRow
            blocked={deleteBlocked}
            conversationId={conversation.id}
            danger
            icon={<TrashIcon />}
          >
            Delete this channel
          </LinkOutRow>
        </div>
      ) : null}
    </>
  );
}
