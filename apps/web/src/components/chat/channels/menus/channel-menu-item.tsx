import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function ChannelMenuItem({
  danger = false,
  hotkey,
  icon,
  label,
  onClick,
  shortcut,
}: {
  readonly danger?: boolean;
  readonly hotkey?: string;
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
      data-shortcut={hotkey}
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
