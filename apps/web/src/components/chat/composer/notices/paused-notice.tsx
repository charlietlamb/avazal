import { Notice } from "@avazal/ui/components/notice";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useChatDirectory } from "@/components/chat/chat-context";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
import { startChatConnect } from "@/errors/show-error-toast";

export function PausedNotice() {
  const { provider } = useChatDirectory();
  const label = provider === null ? "chat" : PROVIDER_LABEL[provider];
  return (
    <Notice role="status" variant="card">
      <Notice.Icon render={<UnpluggedIcon />} />
      <Notice.Text>
        <Notice.Title>Reconnect {label} to send</Notice.Title>
        <Notice.Detail>Reading and search still work.</Notice.Detail>
      </Notice.Text>
      {provider === null ? null : (
        <Notice.Action onClick={() => startChatConnect(provider)}>
          Reconnect
        </Notice.Action>
      )}
    </Notice>
  );
}
