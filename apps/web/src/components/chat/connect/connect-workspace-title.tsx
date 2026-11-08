import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/connect/provider-display";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { startChatConnect } from "@/errors/show-error-toast";

const HEAD_BOX =
  "flex h-8.5 min-w-0 flex-1 items-center gap-2 rounded-md pr-1.5 pl-2.5 font-medium text-label leading-5";

export function ConnectWorkspaceTitle({
  linking = false,
}: {
  readonly linking?: boolean;
}) {
  const { connectable } = useChatDirectory();
  const label = PROVIDER_LABEL[CONNECTABLE];
  if (linking) {
    return (
      <p
        className={cn(
          HEAD_BOX,
          "bg-chip text-ink-secondary ring-1 ring-border ring-inset"
        )}
        role="status"
      >
        <RingSpinner
          className="stroke-ink-secondary"
          size={14}
          strokeWidth={1.6}
        />
        <span className="truncate">Waiting for {label}…</span>
      </p>
    );
  }
  if (!connectable.includes(CONNECTABLE)) {
    return <span className="h-7" />;
  }
  return (
    <button
      className={cn(
        HEAD_BOX,
        `bg-brand text-primary-foreground outline-none hover:bg-brand/90 ${FOCUS_RING}`
      )}
      data-design="connect-workspace-title"
      onClick={() => startChatConnect(CONNECTABLE)}
      type="button"
    >
      <ProviderMark className="size-3.5 shrink-0" provider={CONNECTABLE} />
      <span className="truncate">Connect {label}</span>
    </button>
  );
}
