import { cn } from "@avazal/ui/lib/utils";
import { Checkbox } from "@base-ui/react/checkbox";
import {
  ScopeCheck,
  scopeRowClass,
} from "@/ledger/features/sources/scope-check";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

export function ScopeRow({
  item,
  disabled,
  dense = false,
  onToggle,
}: {
  readonly item: ScopeItem;
  readonly disabled: boolean;
  readonly dense?: boolean;
  readonly onToggle: (item: ScopeItem, selected: boolean) => void;
}) {
  const pending = item.selected ? item.pendingMeta : undefined;
  const meta = pending ?? item.meta;
  return (
    <Checkbox.Root
      checked={item.selected}
      className={scopeRowClass(dense)}
      disabled={disabled}
      onCheckedChange={(selected) => onToggle(item, selected)}
    >
      <ScopeCheck />
      <span className="flex min-w-0 items-center gap-0.75 text-label/4.5">
        {item.glyph === undefined ? null : (
          <span className="shrink-0 text-icon">{item.glyph}</span>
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
      {meta === undefined ? null : (
        <span
          className={cn(
            "ml-auto shrink-0 text-xs/4",
            pending === undefined ? "text-ink-faint" : "text-attention"
          )}
        >
          {meta}
        </span>
      )}
    </Checkbox.Root>
  );
}
