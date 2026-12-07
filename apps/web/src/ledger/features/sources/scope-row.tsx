import { cn } from "@avazal/ui/lib/utils";
import { Checkbox } from "@base-ui/react/checkbox";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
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
  return (
    <Checkbox.Root
      checked={item.selected}
      className={cn(
        "group flex shrink-0 cursor-default items-center gap-2.5 rounded-md px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-disabled:hover:bg-transparent",
        dense ? "h-7.5" : "h-9"
      )}
      disabled={disabled}
      onCheckedChange={(selected) => onToggle(item, selected)}
    >
      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-xs text-panel shadow-[inset_0_0_0_1px_var(--color-edge)] group-data-checked:bg-ink group-data-checked:shadow-none">
        <Checkbox.Indicator className="flex">
          <Icon glyph={checkGlyph} size={10} />
        </Checkbox.Indicator>
      </span>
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
      {item.meta === undefined ? null : (
        <span className="ml-auto shrink-0 text-ink-faint text-xs/4">
          {item.meta}
        </span>
      )}
    </Checkbox.Root>
  );
}
