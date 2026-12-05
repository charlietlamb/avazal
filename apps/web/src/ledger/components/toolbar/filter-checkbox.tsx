import { cn } from "@avazal/ui/lib/utils";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function FilterCheckbox({ checked }: { readonly checked: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-xs",
        checked ? "bg-ink text-background" : "inset-ring inset-ring-edge"
      )}
    >
      {checked ? <Icon glyph={checkGlyph} size={10} /> : null}
    </div>
  );
}
