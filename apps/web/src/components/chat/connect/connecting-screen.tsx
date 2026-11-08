import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { clearConnectPending } from "@/chat/connect/connect-pending";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { ChatArt } from "@/components/shell/empty-art";
import { startChatConnect } from "@/errors/show-error-toast";

export function ConnectingScreen() {
  const label = PROVIDER_LABEL[CONNECTABLE];
  return (
    <EmptyState variant="connect">
      <EmptyState.Icon>
        <ChatArt />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>Finish in your browser</EmptyState.Title>
        <EmptyState.Description>{`Approve Avazal in the ${label} tab we opened. This page carries on by itself once you do.`}</EmptyState.Description>
      </EmptyState.Content>
      <EmptyState.Actions>
        <Button
          className="h-8 rounded-md bg-chip px-3 font-medium text-ink-menu"
          data-design="reopen-connect"
          onClick={() => startChatConnect(CONNECTABLE)}
          size="mail"
          variant="line"
        >
          Reopen {label}
        </Button>
        <Button
          className="h-8 px-2 text-ink-muted"
          onClick={clearConnectPending}
          size="mail"
          variant="quiet"
        >
          Cancel
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
}
