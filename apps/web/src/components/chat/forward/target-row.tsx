import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { conversationSpeaker, conversationTitle } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

const KIND_LABEL: Record<Conversation["kind"], string> = {
  channel: "Channel",
  private: "Private channel",
  dm: "DM",
  group: "Group DM",
  self: "You",
};

export function TargetRow({
  conversation,
  onPick,
}: {
  readonly conversation: Conversation;
  readonly onPick: (id: ConversationId) => void;
}) {
  const { me, members } = useChatDirectory();
  const speaker = conversationSpeaker(conversation, members, me);
  return (
    <button
      className="flex h-8 w-full shrink-0 items-center gap-2.5 rounded-item px-2 text-left outline-none hover:bg-chip focus-visible:bg-chip"
      onClick={() => onPick(conversation.id)}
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
