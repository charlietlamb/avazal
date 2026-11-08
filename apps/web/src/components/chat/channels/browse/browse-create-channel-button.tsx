import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { PlusIcon } from "@/components/chat/channels/channel-icons";

export function BrowseCreateChannelButton() {
  return (
    <button
      className={cn(
        "flex h-6.5 items-center gap-1.5 rounded-sm px-2 font-medium text-ink-secondary text-xs leading-4 outline-none hover:bg-alpha-4",
        FOCUS_RING
      )}
      onClick={() => openChannelDialog({ kind: "create" })}
      type="button"
    >
      <PlusIcon className="size-3" />
      Create channel
    </button>
  );
}
