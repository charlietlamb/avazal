import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import {
  conversationSpeaker,
  conversationTitle,
  isDirect,
} from "@/chat/directory/chat-directory";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { PickerFilter } from "@/components/chat/search/filters/picker-filter";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { PickerOption } from "@/components/pickers/picker-list";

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
      empty="Anywhere"
      label="In"
      onChange={onChange}
      options={options}
      placeholder="Find a channel or DM"
      value={value}
    />
  );
}
