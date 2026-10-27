import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_HINT, MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";

export function ChannelMenuItem({
  danger = false,
  icon,
  label,
  onClick,
  shortcut,
}: {
  readonly danger?: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
  readonly shortcut?: string;
}) {
  return (
    <DropdownMenuItem
      className={cn(
        danger && "text-destructive data-highlighted:text-destructive"
      )}
      onClick={onClick}
    >
      <span
        className={cn(
          MENU_ICON,
          "flex items-center justify-center",
          danger && "text-destructive"
        )}
      >
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      {shortcut === undefined ? null : (
        <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>
      )}
    </DropdownMenuItem>
  );
}

export function ChannelLinkItem({
  icon,
  label,
  to,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <DropdownMenuItem onClick={() => open(to)}>
      <span className={cn(MENU_ICON, "flex items-center justify-center")}>
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <LinkOutLabel className={cn(MENU_HINT, "[&_svg]:size-2.5")} />
    </DropdownMenuItem>
  );
}
