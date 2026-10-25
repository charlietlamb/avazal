import { DropdownMenuItem } from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import {
  MENU_ICON,
  MENU_ITEM,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";

export const CHANNEL_MENU_ITEM = cn(MENU_ITEM, "h-7");

export function ChannelMenuItem({
  danger = false,
  icon,
  label,
  onClick,
}: {
  readonly danger?: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <DropdownMenuItem
      className={cn(
        CHANNEL_MENU_ITEM,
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
    <DropdownMenuItem className={CHANNEL_MENU_ITEM} onClick={() => open(to)}>
      <span className={cn(MENU_ICON, "flex items-center justify-center")}>
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <LinkOutLabel className={cn(MENU_SHORTCUT, "[&_svg]:size-2.5")} />
    </DropdownMenuItem>
  );
}
