import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ConversationComposerProvider } from "@/components/chat/composer/variants/conversation-composer-provider";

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
        <Composer.Typing
          conversationId={conversation.id}
          key={rootId}
          threadRootId={rootId}
        />
        <Composer.Card>
          <Composer.AgentHeader />
          <Composer.Scheduled />
          <Composer.Body>
            <Composer.Input />
            <Composer.Attachments />
            <Composer.AlsoSend />
            <Composer.Toolbar>
              <Composer.Plus />
              <Composer.Emoji />
              <Composer.More />
              <Composer.Agent />
              <Composer.Spacer />
              <Composer.Waiting />
              <Composer.Send />
            </Composer.Toolbar>
          </Composer.Body>
        </Composer.Card>
      </Composer.Frame>
      <Composer.Snippet />
      <Composer.Link />
    </ConversationComposerProvider>
  );
}
