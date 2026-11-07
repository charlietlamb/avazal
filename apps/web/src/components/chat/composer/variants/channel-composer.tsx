import type { Conversation } from "@avazal/schema/chat/chat";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ConversationComposerProvider } from "@/components/chat/composer/variants/conversation-composer-provider";
import { TypingIndicator } from "@/components/chat/stream/typing-indicator";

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
      <Composer.Frame expandDropzone>
        <Composer.Suggestions />
        <Composer.Card>
          <Composer.Scheduled />
          <Composer.Body>
            <Composer.Input />
            <Composer.Attachments />
            <Composer.Toolbar>
              <Composer.Plus />
              <Composer.Emoji />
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
      <Composer.Link />
    </ConversationComposerProvider>
  );
}
