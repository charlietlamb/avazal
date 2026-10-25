import { DropdownMenuItem } from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MENU_ICON, MENU_ITEM } from "@/components/mail/floating-menu";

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
