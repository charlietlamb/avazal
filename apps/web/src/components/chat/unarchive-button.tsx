import type { Conversation } from "@avazal/schema/chat";
import { openChannelDialog } from "@/chat/channel-dialogs";

export function UnarchiveButton({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <button
      className="flex h-7.5 shrink-0 items-center rounded-control px-3 font-medium text-ink text-label leading-4 shadow-line outline-none transition-colors hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50"
      onClick={() => openChannelDialog({ kind: "unarchive", conversation })}
      type="button"
    >
      Unarchive
    </button>
  );
}
