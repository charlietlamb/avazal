import type { Conversation } from "@avazal/schema/chat";
import { Composer } from "@/components/chat/composer/composer";
import { ConversationComposerProvider } from "@/components/chat/composer/conversation-composer-provider";
import { TypingIndicator } from "@/components/chat/typing-indicator";

export function ChannelComposer({
  conversation,
  onEditLast,
  placeholder,
}: {
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
}) {
  return (
    <ConversationComposerProvider
      conversation={conversation}
      onEditLast={onEditLast}
      placeholder={placeholder}
      threadRootId={null}
    >
      <Composer.Frame>
        <Composer.Suggestions />
        <Composer.Card>
          <Composer.Scheduled />
          <Composer.Body>
            <Composer.Attachments />
            <Composer.Input />
            <Composer.Toolbar>
              <Composer.Plus />
              <Composer.Emoji />
              <Composer.Mention />
              <Composer.More />
              <Composer.Spacer />
              <Composer.Waiting />
              <Composer.Submit>
                <Composer.Schedule />
              </Composer.Submit>
            </Composer.Toolbar>
          </Composer.Body>
        </Composer.Card>
      </Composer.Frame>
      <TypingIndicator conversationId={conversation.id} threadRootId={null} />
      <Composer.Snippet />
    </ConversationComposerProvider>
  );
}
