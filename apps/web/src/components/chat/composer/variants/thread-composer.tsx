import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ConversationComposerProvider } from "@/components/chat/composer/variants/conversation-composer-provider";
import { TypingIndicator } from "@/components/chat/stream/typing-indicator";

export function ThreadComposer({
  conversation,
  rootId,
}: {
  readonly conversation: Conversation;
  readonly rootId: ExternalId;
}) {
  return (
    <ConversationComposerProvider
      conversation={conversation}
      placeholder="Reply…"
      threadRootId={rootId}
    >
      <Composer.Frame expandDropzone>
        <Composer.Suggestions />
        <Composer.Card>
          <Composer.Scheduled />
          <Composer.Body>
            <Composer.Input />
            <Composer.Attachments />
            <Composer.AlsoSend />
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
      <TypingIndicator conversationId={conversation.id} threadRootId={rootId} />
      <Composer.Snippet />
      <Composer.Link />
    </ConversationComposerProvider>
  );
}
