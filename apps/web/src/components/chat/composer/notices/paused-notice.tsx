import { Notice } from "@avazal/ui/components/notice/notice";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { startChatConnect } from "@/errors/show-error-toast";

export function PausedNotice() {
  const { provider } = useChatDirectory();
  const label = provider === null ? "chat" : PROVIDER_LABEL[provider];
  return (
    <Notice role="status" variant="card">
      <Notice.Icon render={<UnpluggedIcon />} />
      <Notice.Body>
        <Notice.Title>Reconnect {label} to send</Notice.Title>
        <Notice.Text>Reading and search still work.</Notice.Text>
      </Notice.Body>
      {provider === null ? null : (
        <Notice.Action onClick={() => startChatConnect(provider)}>
          Reconnect
        </Notice.Action>
      )}
    </Notice>
  );
}
