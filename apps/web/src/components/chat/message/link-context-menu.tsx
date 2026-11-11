import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { CopyLinkMenuItem } from "@/components/chat/message/copy-link-menu-item";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";

export function LinkContextMenu({
  children,
  className,
  url,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly url: string;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<span className={cn("contents", className)} />}
      >
        {children}
      </ContextMenuTrigger>
      <DropdownMenuContent
        className="w-48"
        data-link-menu=""
        onKeyDown={runMenuShortcut}
      >
        <CopyLinkMenuItem url={url} />
        <ChannelMenuItem
          hotkey="o"
          icon={<ArrowOutIcon />}
          label="Open link"
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
          shortcut="O"
        />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
