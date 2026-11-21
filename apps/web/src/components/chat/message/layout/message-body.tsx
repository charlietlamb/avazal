import { EditComposer } from "@/components/chat/composer/variants/edit-composer";
import { EditComposerProvider } from "@/components/chat/composer/variants/edit-composer-provider";
import {
  MessagePayload,
  type MessageTone,
} from "@/components/chat/message/layout/message-payload";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageBody({
  tone = "default",
}: {
  readonly tone?: MessageTone;
}) {
  const { actions, meta, state } = useMessage();
  const { message } = state;
  if (state.editing && actions !== null && meta.conversation !== undefined) {
    return (
      <EditComposerProvider
        conversation={meta.conversation}
        initial={message.content}
        label="Edit message"
        messageId={message.id}
        onCancel={actions.stopEditing}
        onSave={(content) => {
          actions.api.edit(message, content).catch(() => undefined);
          actions.stopEditing();
        }}
        placeholder="Message"
      >
        <EditComposer />
      </EditComposerProvider>
    );
  }
  return <MessagePayload message={message} tone={tone} />;
}
