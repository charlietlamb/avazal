import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import { CommandItem } from "@avazal/ui/components/ui/dialog/command";
import {
  PALETTE_ICON,
  PALETTE_ITEM,
  PALETTE_NAME,
  PALETTE_SELECTED_NAME,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";

export function DashboardSearchRow({
  onSelect,
  text,
}: {
  readonly onSelect: () => void;
  readonly text: string;
}) {
  return (
    <CommandItem
      className={PALETTE_ITEM}
      forceMount
      onSelect={onSelect}
      value="search-events"
    >
      <CommandPalette.SearchIcon className={PALETTE_ICON} />
      <span
        className={cn(PALETTE_NAME, "text-ink-menu", PALETTE_SELECTED_NAME)}
      >
        Search events for "{text}"
      </span>
      <CommandPalette.EnterKey />
    </CommandItem>
  );
}
