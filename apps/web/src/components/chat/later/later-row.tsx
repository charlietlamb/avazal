import type { LaterItem, LaterState } from "@avazal/schema/chat-saved";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { List } from "@avazal/ui/components/list";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import {
  conversationTitle,
  conversationWithId,
  isDirect,
  type Members,
  speakerOf,
} from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";
import type { LaterPatch } from "@/chat/later-cache";
import { laterPreview } from "@/chat/later-view";
import { shownName } from "@/chat/preference-view";
import { dayClock } from "@/chat/saved-time";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { CompleteIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { LaterMoreMenu } from "@/components/chat/later/later-more-menu";
import { ReminderMenu } from "@/components/chat/later/reminder-menu";

const ICON_BUTTON = `relative flex size-6 shrink-0 items-center justify-center rounded-item text-icon outline-none hover:bg-alpha-4 hover:text-ink ${FOCUS_RING} aria-pressed:text-ink`;

const UNKNOWN_AUTHOR = { _tag: "Unknown" } as const;

export function LaterRow({
  item,
  members,
  onChange,
  onRemove,
  reminderMenu,
  reminderTime,
}: {
  readonly item: LaterItem;
  readonly members: Members;
  readonly onChange: (patch: LaterPatch) => void;
  readonly onRemove: () => void;
  readonly reminderMenu: boolean;
  readonly reminderTime: string;
}) {
  const { conversations, now } = useChatDirectory();
  const navigate = useNavigate();
  const { message } = item;
  const conversation = conversationWithId(conversations, item.conversationId);
  const { names } = useChatDisplay();
  const author = message?.author ?? UNKNOWN_AUTHOR;
  const speaker = speakerOf(author, members);
  const name =
    author._tag === "Member"
      ? shownName(members.get(author.memberId), speaker.name, names)
      : speaker.name;
  const direct = conversation !== undefined && isDirect(conversation);
  const target: ChatView = {
    kind: "conversation",
    conversationId: item.conversationId,
    threadId:
      message?.thread !== null &&
      message?.thread !== undefined &&
      message.thread.rootId !== message.id
        ? message.thread.rootId
        : null,
  };
  const completed = item.state === "completed";
  const move = (state: LaterState) => onChange({ state });
  return (
    <List.Row>
      <List.RowLink
        aria-label={`Open message from ${speaker.name}`}
        render={<ChatLink to={target} />}
      />
      <ChatAvatar speaker={speaker} />
      <List.Content className="gap-0.5">
        <span className="flex h-5 min-w-0 items-center gap-1.5">
          <span className="shrink-0 truncate font-medium text-ink text-label">
            {name}
          </span>
          {conversation === undefined || direct ? null : (
            <ConversationIcon
              className="size-2.75 shrink-0 text-ink-subtle"
              conversation={conversation}
            />
          )}
          <span className="min-w-0 truncate text-ink-faint text-xs">
            {conversation === undefined || direct
              ? "Direct message"
              : conversationTitle(conversation, members)}
          </span>
          {message === null ? null : (
            <span className="shrink-0 text-ink-subtle text-xs">
              · {dayClock(message.sentAt, now, browserTimeZone())}
            </span>
          )}
        </span>
        <span className="text-ink-body text-label">
          {laterPreview(message)}
        </span>
      </List.Content>
      <ReminderMenu
        defaultOpen={reminderMenu}
        onRemind={(remindAt) => onChange({ remindAt })}
        remindAt={item.remindAt}
        reminderTime={reminderTime}
      />
      <List.Actions className="w-14 gap-1 self-center">
        <button
          aria-label={completed ? "Move to in progress" : "Mark complete"}
          aria-pressed={completed}
          className={cn(ICON_BUTTON, "[&_svg]:size-3.5")}
          onClick={() => move(completed ? "in_progress" : "completed")}
          type="button"
        >
          <CompleteIcon />
        </button>
        <LaterMoreMenu
          className={cn(ICON_BUTTON, "[&_svg]:size-3.5")}
          onMove={move}
          onOpen={() => {
            navigate({ to: ".", search: patchChatSearch(target) }).catch(
              () => undefined
            );
          }}
          onRemove={onRemove}
          state={item.state}
        />
      </List.Actions>
    </List.Row>
  );
}
