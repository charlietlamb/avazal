import { EditingComposer } from "@/components/chat/composer/editing-composer";
import { useMessage } from "@/components/chat/message/message-context";
import {
  MessagePayload,
  type MessageTone,
} from "@/components/chat/message/message-payload";

export function MessageBody({
  tone = "default",
}: {
  readonly tone?: MessageTone;
}) {
  const { actions, meta, state } = useMessage();
  const { message } = state;
  if (state.editing && actions !== null && meta.conversation !== undefined) {
    return (
      <EditingComposer
        conversation={meta.conversation}
        initial={message.content}
        messageId={message.id}
        onCancel={actions.stopEditing}
        onSave={(content) => {
          actions.api.edit(message, content);
          actions.stopEditing();
        }}
      />
    );
  }
  return <MessagePayload message={message} tone={tone} />;
}
