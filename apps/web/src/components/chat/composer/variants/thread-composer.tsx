import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ConversationComposerCard } from "@/components/chat/composer/variants/conversation-composer-card";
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
        <ConversationComposerCard header={<Composer.AgentHeader />}>
          <Composer.AlsoSend />
        </ConversationComposerCard>
      </Composer.Frame>
      <Composer.Snippet />
      <Composer.Link />
    </ConversationComposerProvider>
  );
}
