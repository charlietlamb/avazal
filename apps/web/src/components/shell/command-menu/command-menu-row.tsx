import { Badge } from "@avazal/ui/components/badge/badge";
import { CommandItem } from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_HINT, PALETTE_ITEM } from "@avazal/ui/lib/popup";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { CommandMenuEnterKey } from "@/components/shell/command-menu/command-menu-enter-key";
import { CommandMenuName } from "@/components/shell/command-menu/command-menu-name";

export function CommandMenuRow({
  item,
  onSelect,
  query,
}: {
  readonly item: CommandMenuItem;
  readonly onSelect: () => void;
  readonly query: string;
}) {
  return (
    <CommandItem className={PALETTE_ITEM} onSelect={onSelect} value={item.key}>
      {item.icon}
      <CommandMenuName
        label={item.label}
        query={query}
        unread={item.unread === true}
      />
      {item.unread === true ? <Badge variant="dot" /> : null}
      {item.count === undefined ? null : (
        <span className="shrink-0 text-ink-muted text-xs tabular-nums leading-4">
          {item.count}
        </span>
      )}
      {item.hint === null ? null : (
        <span className={PALETTE_HINT}>{item.hint}</span>
      )}
      <CommandMenuEnterKey />
    </CommandItem>
  );
}
