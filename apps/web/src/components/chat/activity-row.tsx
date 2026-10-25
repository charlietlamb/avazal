import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { type ActivityRowModel, isThreadReply } from "@/chat/activity-rows";
import { type AppButton, firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import {
  conversationTitle,
  isDirect,
  memberSpeaker,
  speakerOf,
} from "@/chat/chat-directory";
import { activityTime } from "@/chat/chat-time";
import { BlockButton } from "@/components/chat/block-button";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DotsIcon, ThreadInIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";

const MAX_ROW_BUTTONS = 2;

function RowActions({
  actions,
}: {
  readonly actions: readonly AppButton[] | null;
}) {
  if (actions === null) {
    return null;
  }
  return (
    <>
      {actions.slice(0, MAX_ROW_BUTTONS).map((button, index) => (
        <BlockButton
          button={button}
          id={`row:${index}`}
          key={`action:${index}`}
          size="sm"
        />
      ))}
      <span className="flex size-5.5 items-center justify-center text-icon">
        <DotsIcon />
      </span>
    </>
  );
}

function Where({ row }: { readonly row: ActivityRowModel }) {
  const { members } = useChatDirectory();
  if (row.conversation === null) {
    return null;
  }
  const title = conversationTitle(row.conversation, members);
  if (isDirect(row.conversation)) {
    return (
      <span className="truncate">
        {row.conversation.kind === "group" ? title : "Direct message"}
      </span>
    );
  }
  return isThreadReply(row.item) ? (
    <>
      <ThreadInIcon className="size-3 shrink-0 text-ink-subtle" />
      <span className="truncate">Thread in {title}</span>
    </>
  ) : (
    <>
      <ConversationIcon
        className="size-3 shrink-0 text-ink-subtle"
        conversation={row.conversation}
      />
      <span className="truncate">{title}</span>
    </>
  );
}

const previewTone = (unread: boolean, actionable: boolean): string => {
  if (!unread) {
    return "text-ink-muted";
  }
  return actionable ? "text-ink" : "text-ink-secondary";
};

export const ActivityRow = memo(function ActivityRow({
  row,
}: {
  readonly row: ActivityRowModel;
}) {
  const { members, now } = useChatDirectory();
  const speaker =
    row.item.kind === "reaction" && row.item.actorId !== null
      ? memberSpeaker(members, row.item.actorId)
      : speakerOf(row.item.message.author, members);
  const actions = firstButtons(appBlocksOf(row.item.message));
  return (
    <ChatLink
      className="flex h-8.5 shrink-0 items-center gap-2.5 rounded-md px-3 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-tab-edge"
      to={row.target}
    >
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-xs",
          row.unread && "bg-unread"
        )}
      />
      <ChatAvatar size="xs" speaker={speaker} />
      <span
        className={cn(
          "w-30 shrink-0 truncate font-medium text-label leading-4.5",
          row.unread ? "text-ink" : "text-ink-secondary"
        )}
      >
        {speaker.name}
      </span>
      <span className="flex w-32.5 shrink-0 items-center gap-1 font-medium text-ink-faint text-xs">
        <Where row={row} />
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-label leading-4.5",
          previewTone(row.unread, actions !== null)
        )}
      >
        {row.preview}
      </span>
      <span className="flex w-72.5 shrink-0 items-center justify-end gap-1.5 max-xl:hidden">
        <RowActions actions={actions} />
      </span>
      <time
        className="w-11 shrink-0 text-right text-ink-subtle text-xs"
        dateTime={row.item.at.toISOString()}
      >
        {activityTime(row.item.at, now)}
      </time>
    </ChatLink>
  );
});
