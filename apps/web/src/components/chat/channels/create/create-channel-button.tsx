import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { PlusIcon } from "@/components/chat/channels/channel-icons";

export function CreateChannelButton() {
  return (
    <IconButton
      aria-label="Add channels"
      className="opacity-0 pointer-coarse:opacity-100 hover:text-ink-secondary focus-visible:opacity-100 group-hover/section:opacity-100"
      onClick={() => openChannelDialog({ kind: "create" })}
      size="xs"
      variant="faint"
    >
      <PlusIcon />
    </IconButton>
  );
}
