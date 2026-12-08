import { cn } from "@avazal/ui/lib/utils";
import { dashGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import type { BulkCheck } from "@/ledger/features/sources/scope-selection";

export const scopeRowClass = (dense: boolean) =>
  cn(
    "group flex shrink-0 cursor-default items-center gap-2.5 rounded-md px-2 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-[selected=true]:bg-alpha-4 data-disabled:hover:bg-transparent",
    dense ? "h-7.5" : "h-9"
  );

export function ScopeCheck({ check }: { readonly check: BulkCheck }) {
  return (
    <span
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-xs text-panel",
        check === "none"
          ? "shadow-[inset_0_0_0_1px_var(--color-edge)]"
          : "bg-ink"
      )}
    >
      {check === "none" ? null : (
        <Icon glyph={check === "all" ? checkGlyph : dashGlyph} size={10} />
      )}
    </span>
  );
}
