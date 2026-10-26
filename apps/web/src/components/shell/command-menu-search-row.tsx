import { CommandItem } from "@avazal/ui/components/ui/command";
import { cn } from "@avazal/ui/lib/utils";
import { CommandMenuEnterKey } from "@/components/shell/command-menu-enter-key";
import { MenuSearchGlyph } from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import {
  COMMAND_ROW,
  COMMAND_ROW_HINT,
  COMMAND_ROW_NAME,
} from "@/components/shell/command-menu-styles";

const SEARCH_ROW_VALUE = "command-menu:search";

export function CommandMenuSearchRow({
  onSelect,
  text,
}: {
  readonly onSelect: () => void;
  readonly text: string;
}) {
  return (
    <CommandItem
      className={COMMAND_ROW}
      onSelect={onSelect}
      value={SEARCH_ROW_VALUE}
    >
      <CommandMenuIcon icon={MenuSearchGlyph} />
      <span
        className={cn(
          COMMAND_ROW_NAME,
          "text-ink-menu group-data-[selected=true]/command-item:text-ink"
        )}
      >
        Search messages for "{text}"
      </span>
      <span
        className={cn(
          COMMAND_ROW_HINT,
          "group-data-[selected=true]/command-item:hidden"
        )}
      >
        ⇧↵
      </span>
      <CommandMenuEnterKey />
    </CommandItem>
  );
}
