import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { Kbd } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/provider-display";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatArt } from "@/components/shell/empty-art";
import { startChatConnect } from "@/errors/show-error-toast";

const connect = () => startChatConnect(CONNECTABLE);

export function ConnectCard() {
  const mod = useMetaKeyLabel();
  const { connectable } = useChatDirectory();
  const label = PROVIDER_LABEL[CONNECTABLE];
  const available = connectable.includes(CONNECTABLE);
  useShortcut("enter", {
    meta: true,
    disabled: !available,
    onTrigger: connect,
  });
  if (!available) {
    return (
      <EmptyState variant="connect">
        <EmptyState.Icon>
          <ChatArt />
        </EmptyState.Icon>
        <EmptyState.Content>
          <EmptyState.Title>Chat</EmptyState.Title>
          <EmptyState.Description>{`Connecting a ${label} workspace isn't switched on yet. Email and Calendar work as usual.`}</EmptyState.Description>
        </EmptyState.Content>
        <EmptyState.Actions>{null}</EmptyState.Actions>
      </EmptyState>
    );
  }
  return (
    <EmptyState variant="connect">
      <EmptyState.Icon>
        <ChatArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>Chat</EmptyState.Title>
        <EmptyState.Description>{`Connect ${label} to read, reply and triage every channel and DM here. Avazal acts as you; ${label} stays the source of truth.`}</EmptyState.Description>
      </EmptyState.Content>
      <EmptyState.Actions>
        <Button
          className="h-8 rounded-md px-3"
          data-design="connect-chat-button"
          onClick={connect}
          size="mail"
          variant="brand"
        >
          Connect {label}
          <Kbd className="w-auto px-1" variant="brand">
            {mod}↵
          </Kbd>
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
}
