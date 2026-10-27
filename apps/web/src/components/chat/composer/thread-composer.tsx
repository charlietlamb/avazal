import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Composer } from "@/components/chat/composer/composer";
import { ConversationComposerProvider } from "@/components/chat/composer/conversation-composer-provider";
import { TypingIndicator } from "@/components/chat/typing-indicator";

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
        <div className="pt-2.5">
          <Composer.AlsoSend />
        </div>
      </Composer.Frame>
      <TypingIndicator conversationId={conversation.id} threadRootId={rootId} />
      <Composer.Snippet />
    </ConversationComposerProvider>
  );
}
