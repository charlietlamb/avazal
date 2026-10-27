import { Button } from "@avazal/ui/components/button";
import { clearConnectPending } from "@/chat/connect-pending";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/provider-display";
import { ConnectState } from "@/components/shell/connect-state";
import { ChatArt } from "@/components/shell/empty-art";
import { startChatConnect } from "@/errors/show-error-toast";

export function ConnectingScreen() {
  const label = PROVIDER_LABEL[CONNECTABLE];
  return (
    <ConnectState
      action={
        <>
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
        </>
      }
      art={<ChatArt />}
      description={`Approve Avazal in the ${label} tab we opened. This page carries on by itself once you do.`}
      title="Finish in your browser"
    />
  );
}
