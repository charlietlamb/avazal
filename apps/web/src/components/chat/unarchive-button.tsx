import type { Conversation } from "@avazal/schema/chat";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { openChannelDialog } from "@/chat/channel-dialogs";

export function UnarchiveButton({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <button
      className={`flex h-7.5 shrink-0 items-center rounded-control px-3 font-medium text-ink text-label leading-4 shadow-line outline-none transition-colors hover:bg-alpha-4 ${FOCUS_RING} disabled:opacity-50`}
      onClick={() => openChannelDialog({ kind: "unarchive", conversation })}
      type="button"
    >
      Unarchive
    </button>
  );
}
