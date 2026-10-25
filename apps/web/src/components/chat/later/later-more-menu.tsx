import type { LaterState } from "@avazal/schema/chat-saved";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { MoreIcon } from "@/components/chat/chat-icons";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";

export function LaterMoreMenu({
  className,
  onMove,
  onOpen,
  onRemove,
  state,
}: {
  readonly className: string;
  readonly onMove: (state: LaterState) => void;
  readonly onOpen: () => void;
  readonly onRemove: () => void;
  readonly state: LaterState;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More actions" className={className}>
        <MoreIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(FLOATING_MENU, "w-52")}>
        {state === "archived" ? null : (
          <DropdownMenuItem
            className={MENU_ITEM}
            onClick={() => onMove("archived")}
          >
            Archive
          </DropdownMenuItem>
        )}
        {state === "in_progress" ? null : (
          <DropdownMenuItem
            className={MENU_ITEM}
            onClick={() => onMove("in_progress")}
          >
            Move to in progress
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={MENU_ITEM} onClick={onRemove}>
          Remove from Later
        </DropdownMenuItem>
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
        <DropdownMenuItem className={MENU_ITEM} onClick={onOpen}>
          Open message
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
