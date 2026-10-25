import { connectChat } from "@/chat/connect-chat";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/provider-display";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PlusIcon } from "@/components/mail/nav-icons";

export function ConnectWorkspaceTitle() {
  const { connectable } = useChatDirectory();
  if (!connectable.includes(CONNECTABLE)) {
    return <span className="h-7" />;
  }
  return (
    <button
      className="flex h-7 min-w-0 items-center gap-1.5 rounded-control px-2 text-ink-muted outline-none hover:bg-chip hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
      onClick={() => connectChat(CONNECTABLE).catch(() => undefined)}
      type="button"
    >
      <PlusIcon className="size-3 shrink-0" />
      <span className="truncate font-semibold text-label leading-4">
        Connect {PROVIDER_LABEL[CONNECTABLE]}
      </span>
    </button>
  );
}
