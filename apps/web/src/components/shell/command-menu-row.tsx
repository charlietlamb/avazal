import { CommandItem } from "@avazal/ui/components/ui/command";
import { UnreadDot } from "@avazal/ui/components/unread-dot";
import type { CommandMenuItem } from "@/command-menu/command-menu-types";
import { CommandMenuEnterKey } from "@/components/shell/command-menu-enter-key";
import { CommandMenuName } from "@/components/shell/command-menu-name";
import {
  COMMAND_ROW,
  COMMAND_ROW_HINT,
} from "@/components/shell/command-menu-styles";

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
    <CommandItem className={COMMAND_ROW} onSelect={onSelect} value={item.key}>
      {item.icon}
      <CommandMenuName
        label={item.label}
        query={query}
        unread={item.unread === true}
      />
      {item.unread === true ? <UnreadDot /> : null}
      {item.count === undefined ? null : (
        <span className="shrink-0 text-ink-muted text-xs tabular-nums leading-4">
          {item.count}
        </span>
      )}
      {item.hint === null ? null : (
        <span className={COMMAND_ROW_HINT}>{item.hint}</span>
      )}
      <CommandMenuEnterKey />
    </CommandItem>
  );
}
