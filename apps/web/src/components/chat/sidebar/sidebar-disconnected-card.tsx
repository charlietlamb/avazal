import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
import { SYNC_CARD } from "@/components/chat/connect/sync-card-class";
import { startChatConnect } from "@/errors/show-error-toast";

export function SidebarDisconnectedCard({
  provider,
}: {
  readonly provider: ChatProviderId;
}) {
  return (
    <div
      className={cn(SYNC_CARD, "gap-1.5 p-2.5")}
      data-design="sidebar-disconnected-card"
    >
      <p className="flex items-center gap-2 font-medium text-ink text-label leading-5">
        <UnpluggedIcon className="size-3.5 shrink-0 text-ink-muted" />
        {PROVIDER_LABEL[provider]} disconnected
      </p>
      <p className="text-ink-faint text-xs leading-4">
        Reading works. Sending is paused.
      </p>
      <Button
        className="mt-0.5 w-full text-xs"
        onClick={() => startChatConnect(provider)}
        size="mail"
        variant="brand"
      >
        Reconnect
      </Button>
    </div>
  );
}
