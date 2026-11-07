import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuIcon } from "@/components/chat/message-menu/message-menu-icon";
import { MessageMenuItem } from "@/components/chat/message-menu/message-menu-item";
import { MessageMenuLabel } from "@/components/chat/message-menu/message-menu-label";
import { MessageMenuNote } from "@/components/chat/message-menu/message-menu-note";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderMark } from "@/components/chat/sources/provider-mark";

export function OpenInProviderItem({ label }: { readonly label: string }) {
  const { actions, state } = useMessage();
  const { provider } = useChatDirectory();
  return (
    <MessageMenuItem
      onSelect={() => actions?.api.openInProvider(state.message)}
    >
      <MessageMenuIcon>
        {provider === null ? null : <ProviderMark provider={provider} />}
      </MessageMenuIcon>
      <MessageMenuLabel>Open in {label}</MessageMenuLabel>
      <MessageMenuNote>↗</MessageMenuNote>
    </MessageMenuItem>
  );
}
