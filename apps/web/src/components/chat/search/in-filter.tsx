import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  conversationSpeaker,
  conversationTitle,
  isDirect,
} from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import {
  PickerFilter,
  type PickerOption,
} from "@/components/chat/search/picker-filter";

const byKindThenName =
  (title: (conversation: Conversation) => string) =>
  (left: Conversation, right: Conversation) =>
    Number(isDirect(left)) - Number(isDirect(right)) ||
    title(left).localeCompare(title(right));

export function InFilter({
  onChange,
  value,
}: {
  readonly onChange: (id: ConversationId | null) => void;
  readonly value: ConversationId | null;
}) {
  const { conversations, me, members } = useChatDirectory();
  const title = (conversation: Conversation) =>
    conversationTitle(conversation, members);
  const options = [...conversations.values()]
    .toSorted(byKindThenName(title))
    .map((conversation): PickerOption<ConversationId> => {
      const speaker = conversationSpeaker(conversation, members, me);
      return {
        id: conversation.id,
        label: title(conversation),
        leading:
          speaker === null ? (
            <ConversationIcon
              className="size-3 text-ink-subtle"
              conversation={conversation}
            />
          ) : (
            <ChatAvatar size="xs" speaker={speaker} />
          ),
      };
    });
  return (
    <PickerFilter
      label="In"
      onChange={onChange}
      options={options}
      placeholder="Find a channel or DM"
      value={value}
    />
  );
}
