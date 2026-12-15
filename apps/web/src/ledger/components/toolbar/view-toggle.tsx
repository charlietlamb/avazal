import { cn } from "@avazal/ui/lib/utils";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  gridGlyph,
  listGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export type ViewMode = "list" | "grid";

const OPTIONS: readonly {
  readonly glyph: Glyph;
  readonly label: string;
  readonly value: ViewMode;
}[] = [
  { value: "list", label: "List view", glyph: listGlyph },
  { value: "grid", label: "Grid view", glyph: gridGlyph },
];

export function ViewToggle({
  value,
  onValueChange,
  className,
}: {
  readonly value: ViewMode;
  readonly onValueChange: (value: ViewMode) => void;
  readonly className?: string;
}) {
  return (
    <fieldset
      className={cn(
        "flex h-7 items-center gap-0.5 rounded-compact p-0.5 shadow-[inset_0_0_0_1px_var(--color-border)]",
        className
      )}
    >
      {OPTIONS.map((option) => (
        <button
          aria-label={option.label}
          aria-pressed={value === option.value}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-[5px] text-icon outline-none hover:text-ink",
            value === option.value && "bg-selected text-ink"
          )}
          key={option.value}
          onClick={() => onValueChange(option.value)}
          type="button"
        >
          <Icon glyph={option.glyph} size={14} />
        </button>
      ))}
    </fieldset>
  );
}
