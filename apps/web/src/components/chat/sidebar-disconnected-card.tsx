import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { UnpluggedIcon } from "@/components/chat/chat-icons";
import { RingSpinner } from "@/components/chat/ring-spinner";
import { startChatConnect } from "@/errors/show-error-toast";

interface CardAction {
  readonly label: string;
  readonly pendingLabel: string;
  readonly run: () => Promise<void>;
}

export function SidebarDisconnectedCard({
  action,
  provider,
  title = `${PROVIDER_LABEL[provider]} disconnected`,
  body = "Reading works. Sending is paused.",
}: {
  readonly action?: CardAction;
  readonly provider: ChatProviderId;
  readonly title?: string;
  readonly body?: string;
}) {
  const run = useMutation({
    mutationFn: async () => {
      await (action === undefined
        ? startChatConnect(provider)
        : action.run().catch(() => undefined));
    },
    retry: false,
  });
  return (
    <div
      className="mx-2 mt-0.5 mb-2 flex shrink-0 flex-col gap-1.5 rounded-md bg-fill-fold p-2.5 ring-1 ring-border ring-inset"
      data-design="sidebar-disconnected-card"
    >
      <p className="flex items-center gap-2 font-medium text-ink text-label leading-5">
        <UnpluggedIcon className="size-3.5 shrink-0 text-ink-muted" />
        {title}
      </p>
      <p className="text-ink-faint text-xs leading-4">{body}</p>
      <Button
        aria-busy={run.isPending}
        className="mt-0.5 w-full text-xs"
        disabled={run.isPending}
        onClick={() => run.mutate()}
        size="mail"
        variant="brand"
      >
        {run.isPending && action !== undefined ? (
          <>
            <RingSpinner size={12} strokeWidth={2} />
            {action.pendingLabel}
          </>
        ) : (
          (action?.label ?? "Reconnect")
        )}
      </Button>
    </div>
  );
}
