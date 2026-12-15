import type { Conversation } from "@avazal/schema/chat/chat";
import { Composer } from "@/components/chat/composer/frame/composer";
import { SurfaceCreateMenu } from "@/components/chat/composer/suggestions/surface-create-menu";
import { ComposerNewList } from "@/components/chat/composer/surfaces/new-list-dialog";
import { ConversationComposerCard } from "@/components/chat/composer/variants/conversation-composer-card";
import { ConversationComposerProvider } from "@/components/chat/composer/variants/conversation-composer-provider";

export function ChannelComposer({
  autoFocus,
  conversation,
  onEditLast,
  placeholder,
}: {
  readonly autoFocus?: boolean;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
}) {
  return (
    <ConversationComposerProvider
      autoFocus={autoFocus}
      conversation={conversation}
      onEditLast={onEditLast}
      placeholder={placeholder}
      threadRootId={null}
    >
      <Composer.Frame expandDropzone>
        <Composer.Suggestions />
        <SurfaceCreateMenu />
        <Composer.Typing
          conversationId={conversation.id}
          key={conversation.id}
          threadRootId={null}
        />
        <ConversationComposerCard />
      </Composer.Frame>
      <Composer.Snippet />
      <Composer.Link />
      <ComposerNewList />
    </ConversationComposerProvider>
  );
}
