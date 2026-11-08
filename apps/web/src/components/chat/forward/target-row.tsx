import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  conversationSpeaker,
  conversationTitle,
} from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const KIND_LABEL: Record<Conversation["kind"], string> = {
  channel: "Channel",
  private: "Private channel",
  dm: "DM",
  group: "Group DM",
  self: "You",
};

export function TargetRow({
  active,
  conversation,
  onPick,
}: {
  readonly active: boolean;
  readonly conversation: Conversation;
  readonly onPick: (id: ConversationId) => void;
}) {
  const { me, members } = useChatDirectory();
  const speaker = conversationSpeaker(conversation, members, me);
  return (
    <button
      aria-selected={active}
      className={cn(MENU_ITEM, "w-full", active && "bg-menu-selected")}
      onClick={() => onPick(conversation.id)}
      role="option"
      type="button"
    >
      {speaker === null ? (
        <span className="w-5 shrink-0 text-center text-ink-muted text-label">
          #
        </span>
      ) : (
        <ChatAvatar speaker={speaker} />
      )}
      <span className="min-w-0 flex-1 truncate font-medium text-ink-secondary text-label leading-4">
        {conversationTitle(conversation, members)}
      </span>
      <span className="text-2xs text-ink-subtle leading-3.5">
        {KIND_LABEL[conversation.kind]}
      </span>
    </button>
  );
}
