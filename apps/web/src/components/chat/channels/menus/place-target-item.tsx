import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { SmallCheckIcon } from "@/components/chat/chat-icons";

export function TargetItem({
  current,
  label,
  onClick,
}: {
  readonly current: boolean;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <DropdownMenuItem onClick={onClick}>
      <span className="flex-1 truncate">{label}</span>
      {current ? <SmallCheckIcon className={MENU_HINT} /> : null}
    </DropdownMenuItem>
  );
}
