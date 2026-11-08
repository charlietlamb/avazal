import { DropdownMenuSubTrigger } from "@avazal/ui/components/overlays/dropdown-menu";
import {
  AccountBellOffIcon,
  AccountChevronIcon,
} from "@/components/shell/account/account-menu-icons";

export function PausedTrigger({ until }: { readonly until: string }) {
  return (
    <DropdownMenuSubTrigger caret={false}>
      <AccountBellOffIcon />
      <span className="flex-1 truncate">Notifications paused</span>
      <span className="flex h-5 shrink-0 items-center gap-1 rounded-item bg-chip pr-1 pl-1.75 text-ink-secondary text-xs leading-4">
        {until}
        <AccountChevronIcon className="size-3 text-ink-subtle" />
      </span>
    </DropdownMenuSubTrigger>
  );
}
