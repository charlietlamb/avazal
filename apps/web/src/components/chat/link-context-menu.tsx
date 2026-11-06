import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import { DropdownMenuContent } from "@avazal/ui/components/dropdown-menu";
import type { ReactNode } from "react";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { CopyLinkMenuItem } from "@/components/chat/copy-link-menu-item";

export function LinkContextMenu({
  children,
  url,
}: {
  readonly children: ReactNode;
  readonly url: string;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger render={<span className="contents" />}>
        {children}
      </ContextMenuTrigger>
      <DropdownMenuContent className="w-48" data-link-menu="">
        <CopyLinkMenuItem url={url} />
        <ChannelMenuItem
          icon={<ArrowOutIcon />}
          label="Open link"
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
        />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
