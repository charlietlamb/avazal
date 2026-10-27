import {
  ListRow,
  RowActions,
  RowLane,
  RowMark,
  RowMeta,
  RowText,
} from "@avazal/ui/components/list-row";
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
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { RowLink } from "@/components/chat/home/row-link";

const MAX_ROW_BUTTONS = 2;

function AppActions({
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
    <ListRow>
      <RowLink label={`${speaker.name}: ${row.preview}`} to={row.target} />
      <RowMark unread={row.unread} />
      <ChatAvatar size="xs" speaker={speaker} />
      <RowLane
        className={cn(
          "w-30 font-medium text-label leading-4.5",
          row.unread ? "text-ink" : "text-ink-secondary"
        )}
      >
        <span className="truncate">{speaker.name}</span>
      </RowLane>
      <RowLane className="w-32.5 gap-1 font-medium text-ink-faint text-xs">
        <Where row={row} />
      </RowLane>
      <RowText className={previewTone(row.unread, actions !== null)}>
        {row.preview}
      </RowText>
      <RowActions always className="w-72.5 max-xl:hidden">
        <AppActions actions={actions} />
      </RowActions>
      <RowMeta className="w-16">
        <time dateTime={row.item.at.toISOString()}>
          {activityTime(row.item.at, now)}
        </time>
      </RowMeta>
    </ListRow>
  );
});
