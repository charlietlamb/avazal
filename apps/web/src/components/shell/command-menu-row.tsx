import { CommandItem, CommandShortcut } from "@avazal/ui/components/ui/command";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";

export function CommandMenuRow({
  item,
  onSelect,
}: {
  readonly item: CommandMenuItem;
  readonly onSelect: () => void;
}) {
  return (
    <CommandItem
      className="h-9 gap-2.5 rounded-control px-2.5 py-0 text-ink-secondary text-label leading-4 data-selected:bg-menu-selected data-selected:text-ink data-selected:*:[svg]:text-ink-secondary"
      forceMount={item.alwaysShown}
      keywords={[...item.keywords]}
      onSelect={onSelect}
      value={item.key}
    >
      {item.icon}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      <CommandShortcut className="text-ink-faint text-xs leading-4 tracking-normal group-data-selected/command-item:text-ink-faint">
        {item.hint}
      </CommandShortcut>
    </CommandItem>
  );
}
