import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import { CommandItem } from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_HINT, PALETTE_ITEM, PALETTE_NAME } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";

export const SEARCH_ROW_VALUE = "command-menu:search";

export function CommandMenuSearchRow({
  onSelect,
  text,
}: {
  readonly onSelect: () => void;
  readonly text: string;
}) {
  return (
    <CommandItem
      className={PALETTE_ITEM}
      onSelect={onSelect}
      value={SEARCH_ROW_VALUE}
    >
      <CommandMenuIcon icon={CommandPalette.SearchIcon} />
      <span
        className={cn(
          PALETTE_NAME,
          "text-ink-menu group-data-[selected=true]/command-item:text-ink"
        )}
      >
        Search messages for "{text}"
      </span>
      <span
        className={cn(
          PALETTE_HINT,
          "group-data-[selected=true]/command-item:hidden"
        )}
      >
        ⇧↵
      </span>
      <CommandPalette.EnterKey />
    </CommandItem>
  );
}
