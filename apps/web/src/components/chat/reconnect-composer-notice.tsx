import { cn } from "@avazal/ui/lib/utils";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { useChatDirectory } from "@/components/chat/chat-context";
import { UnpluggedIcon } from "@/components/chat/chat-icons";

export function ReconnectComposerNotice({
  className,
}: {
  readonly className?: string;
}) {
  const { provider } = useChatDirectory();
  const label = provider === null ? "chat" : PROVIDER_LABEL[provider];
  return (
    <div className={cn("shrink-0 pb-6", className)}>
      <p
        className="flex h-11 items-center gap-2 rounded-lg bg-fill-card px-3 text-ink-subtle text-label leading-5 ring-1 ring-border-subtle ring-inset"
        data-design="reconnect-composer-notice"
        role="status"
      >
        <UnpluggedIcon className="size-3.5 shrink-0 text-ink-faint" />
        Reconnect {label} to send
      </p>
    </div>
  );
}
