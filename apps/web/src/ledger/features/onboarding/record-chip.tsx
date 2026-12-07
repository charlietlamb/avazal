import { tagVariants } from "@avazal/ui/lib/styles/buttons/tag-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function RecordChip({
  children,
  onRemove,
  removeLabel,
}: {
  readonly children: ReactNode;
  readonly onRemove?: () => void;
  readonly removeLabel?: string;
}) {
  return (
    <span className={cn(tagVariants({ size: "sm" }), "text-ink")}>
      {children}
      {onRemove === undefined ? null : (
        <button
          aria-label={removeLabel}
          className="flex text-ink-faint outline-none hover:text-ink focus-visible:text-ink"
          onClick={onRemove}
          type="button"
        >
          <Icon glyph={closeGlyph} size={10} />
        </button>
      )}
    </span>
  );
}

export function MoreCount({ count }: { readonly count: number }) {
  return count > 0 ? (
    <span className="flex h-5.5 items-center text-ink-faint text-xs">
      + {count} more
    </span>
  ) : null;
}
