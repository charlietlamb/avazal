import type { LaterState } from "@avazal/schema/chat/messages/saved";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MoreIcon } from "@/components/chat/chat-icons";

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
      <DropdownMenuContent align="end" className="w-52">
        {state === "archived" ? null : (
          <DropdownMenuItem onClick={() => onMove("archived")}>
            Archive
          </DropdownMenuItem>
        )}
        {state === "in_progress" ? null : (
          <DropdownMenuItem onClick={() => onMove("in_progress")}>
            Move to in progress
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onRemove}>
          Remove from Later
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onOpen}>Open message</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
