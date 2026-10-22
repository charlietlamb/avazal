import { CommandItem, CommandShortcut } from "@avazal/ui/components/ui/command";
import type { Icon } from "@phosphor-icons/react";

export function CommandMenuRow({
  icon: RowIcon,
  label,
  trailing,
  value,
  onSelect,
}: {
  readonly icon: Icon;
  readonly label: string;
  readonly trailing: string | null;
  readonly value: string;
  readonly onSelect: () => void;
}) {
  return (
    <CommandItem
      className="h-9 gap-2.5 rounded-control px-2.5 py-0 text-ink-secondary text-label leading-4 data-selected:bg-menu-selected data-selected:text-ink data-selected:*:[svg]:text-ink-secondary"
      keywords={[label, trailing ?? ""]}
      onSelect={onSelect}
      value={value}
    >
      <RowIcon className="size-3.5 text-ink-muted" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <CommandShortcut className="text-ink-faint text-xs leading-4 tracking-normal group-data-selected/command-item:text-ink-faint">
        {trailing}
      </CommandShortcut>
    </CommandItem>
  );
}
