import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { PlusIcon } from "@/components/chat/channels/channel-icons";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import { HashIcon } from "@/components/chat/chat-icons";

export function ChannelsAddMenu() {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Add channels"
        className={`flex size-5 items-center justify-center rounded-tile text-ink-faint opacity-0 pointer-coarse:opacity-100 outline-none hover:bg-alpha-4 hover:text-ink-secondary focus-visible:opacity-100 ${FOCUS_RING} group-hover/section:opacity-100 data-popup-open:opacity-100 [&_svg]:size-3`}
      >
        <PlusIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <ChannelMenuItem
          icon={<PlusIcon />}
          label="Create a channel"
          onClick={() => openChannelDialog({ kind: "create" })}
        />
        <ChannelMenuItem
          icon={<HashIcon />}
          label="Browse channels"
          onClick={() => openChannelDialog({ kind: "browse" })}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
