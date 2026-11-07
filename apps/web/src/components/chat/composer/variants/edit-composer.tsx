import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Composer } from "@/components/chat/composer/frame/composer";
import { EditComposerProvider } from "@/components/chat/composer/variants/edit-composer-provider";

export function EditComposer({
  conversation,
  initial,
  messageId,
  onDone,
  onSave,
}: {
  readonly conversation: Conversation;
  readonly initial: RichText;
  readonly messageId: ExternalId;
  readonly onDone: () => void;
  readonly onSave: (content: RichText) => Promise<unknown>;
}) {
  return (
    <EditComposerProvider
      conversation={conversation}
      initial={initial}
      messageId={messageId}
      onDone={onDone}
      onSave={onSave}
    >
      <Composer.Frame className="flex flex-col gap-2">
        <Composer.Suggestions />
        <Composer.EditCard>
          <Composer.Input />
        </Composer.EditCard>
        <Composer.Footer>
          <Composer.Hint>Esc to cancel · ↵ to save</Composer.Hint>
          <Composer.Cancel />
          <Composer.Save />
        </Composer.Footer>
      </Composer.Frame>
      <Composer.Link />
    </EditComposerProvider>
  );
}
