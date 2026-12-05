import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import { CommandItem } from "@avazal/ui/components/ui/dialog/command";
import {
  PALETTE_HINT,
  PALETTE_ICON,
  PALETTE_ITEM,
  PALETTE_NAME,
  PALETTE_SELECTED_NAME,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Icon } from "@/ledger/components/icon/icon";
import type { DashboardCommand } from "@/ledger/features/command-menu/use-dashboard-commands";

export function DashboardCommandRow({
  command,
  onSelect,
}: {
  readonly command: DashboardCommand;
  readonly onSelect: () => void;
}) {
  return (
    <CommandItem
      className={PALETTE_ITEM}
      keywords={[command.label, command.hint ?? ""]}
      onSelect={onSelect}
      value={command.key}
    >
      <Icon className={PALETTE_ICON} glyph={command.glyph} size={15} />
      <span
        className={cn(PALETTE_NAME, "text-ink-menu", PALETTE_SELECTED_NAME)}
      >
        {command.label}
      </span>
      {command.hint === undefined ? null : (
        <span className={PALETTE_HINT}>{command.hint}</span>
      )}
      <CommandPalette.EnterKey />
    </CommandItem>
  );
}
