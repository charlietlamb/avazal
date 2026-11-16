import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { ProviderSourceMark } from "@/components/chat/sources/provider-source-mark";

export function ThreadSourceMark({ root }: { readonly root: ChatMessage }) {
  const value = useMessageActions();
  if (value === null) {
    return null;
  }
  return (
    <ProviderSourceMark
      className="size-6 rounded-sm"
      label={(service) => `Open thread in ${service}`}
      markClassName="size-3.5"
      onOpen={() => value.actions.openInProvider(root)}
    />
  );
}
