import { EditComposer } from "@/components/chat/composer/edit-composer";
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
      <EditComposer
        conversation={meta.conversation}
        initial={message.content}
        messageId={message.id}
        onDone={actions.stopEditing}
        onSave={(content) => actions.api.edit(message, content)}
      />
    );
  }
  return <MessagePayload message={message} tone={tone} />;
}
