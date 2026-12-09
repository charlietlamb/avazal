import {
  CommandItem,
  CommandShortcut,
} from "@avazal/ui/components/ui/dialog/command";
import { cn } from "@avazal/ui/lib/utils";
import {
  ScopeCheck,
  scopeRowClass,
} from "@/ledger/features/sources/scope-check";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

export function ScopeRow({
  item,
  disabled,
  dense,
  onToggle,
}: {
  readonly item: ScopeItem;
  readonly disabled: boolean;
  readonly dense: boolean;
  readonly onToggle: () => void;
}) {
  const pending = item.selected ? item.pendingMeta : undefined;
  const meta = pending ?? item.meta;
  const { icon: Glyph } = item;
  return (
    <CommandItem
      aria-checked={item.selected}
      className={scopeRowClass(dense)}
      disabled={disabled}
      onSelect={onToggle}
      value={item.id}
    >
      <ScopeCheck check={item.selected ? "all" : "none"} />
      <span className="flex min-w-0 items-center gap-1">
        {Glyph === undefined ? null : (
          <Glyph className="size-3.5 shrink-0 text-icon" />
        )}
        <span
          className={cn(
            "min-w-0 truncate",
            item.selected ? "font-medium text-ink" : "text-ink-body"
          )}
        >
          {item.name}
        </span>
      </span>
      <CommandShortcut
        className={cn(
          pending === undefined ? "text-ink-faint" : "text-attention"
        )}
      >
        {meta}
      </CommandShortcut>
    </CommandItem>
  );
}
