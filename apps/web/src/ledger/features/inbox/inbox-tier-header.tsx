import type { InboxTier } from "@avazal/ledger/inbox/inbox-tier";
import { cn } from "@avazal/ui/lib/utils";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const TITLE: Record<InboxTier, string> = {
  now: "Now",
  next: "Next",
  later: "Later",
  cleared: "Cleared today",
};

const ROW =
  "flex h-12 shrink-0 items-center px-(--inbox-row-padding) pt-5 font-semibold text-label/4 group-first-of-type/tier:h-7 group-first-of-type/tier:pt-0";

export function InboxTierHeader({
  tier,
  expanded,
  onToggle,
}: {
  readonly tier: InboxTier;
  readonly expanded: boolean;
  readonly onToggle?: () => void;
}) {
  if (onToggle === undefined) {
    return (
      <h2 className={cn(ROW, "text-ink")}>
        <span>{TITLE[tier]}</span>
      </h2>
    );
  }
  return (
    <h2
      className={
        tier === "cleared"
          ? "flex h-8 shrink-0 items-center px-(--inbox-row-padding) font-semibold text-label/4"
          : ROW
      }
    >
      <button
        aria-expanded={expanded}
        className={cn(
          "flex cursor-default items-center gap-1.5 rounded-sm outline-none hover:text-ink focus-visible:outline",
          tier === "cleared" ? "text-ink-muted" : "text-ink-secondary"
        )}
        onClick={onToggle}
        type="button"
      >
        {TITLE[tier]}
        <Icon
          className={cn("text-icon", expanded && "rotate-90")}
          glyph={chevronRightGlyph}
          size={10}
        />
      </button>
    </h2>
  );
}
