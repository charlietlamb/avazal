import type { ChatMessage } from "@avazal/schema/chat-message";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { MessageSourceMark } from "@/components/chat/message-source-mark";

export function ThreadSourceMark({ root }: { readonly root: ChatMessage }) {
  const value = useMessageActions();
  if (value === null) {
    return null;
  }
  return (
    <MessageSourceMark
      className="size-7"
      noun="thread"
      onOpen={() => value.actions.openInProvider(root)}
    />
  );
}
