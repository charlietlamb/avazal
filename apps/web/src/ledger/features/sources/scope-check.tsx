import { cn } from "@avazal/ui/lib/utils";
import { Checkbox } from "@base-ui/react/checkbox";
import { dashGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export const scopeRowClass = (dense: boolean) =>
  cn(
    "group flex shrink-0 cursor-default items-center gap-2.5 rounded-md px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-disabled:hover:bg-transparent",
    dense ? "h-7.5" : "h-9"
  );

export function ScopeCheck() {
  return (
    <span className="flex size-3.5 shrink-0 items-center justify-center rounded-xs text-panel shadow-[inset_0_0_0_1px_var(--color-edge)] group-data-checked:bg-ink group-data-indeterminate:bg-ink group-data-checked:shadow-none group-data-indeterminate:shadow-none">
      <Checkbox.Indicator className="flex">
        <Icon
          className="group-data-indeterminate:hidden"
          glyph={checkGlyph}
          size={10}
        />
        <Icon
          className="hidden group-data-indeterminate:block"
          glyph={dashGlyph}
          size={10}
        />
      </Checkbox.Indicator>
    </span>
  );
}
