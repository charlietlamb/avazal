import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  closeGlyph,
  dashGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  type CheckOutcome,
  checkOutcome,
  mixedOutcomes,
} from "@/ledger/features/timeline/check-outcome";

const TALLY: readonly {
  readonly outcome: CheckOutcome;
  readonly glyph: Glyph;
  readonly className: string;
}[] = [
  {
    outcome: "failed",
    glyph: closeGlyph,
    className: "font-medium text-destructive",
  },
  { outcome: "passed", glyph: checkGlyph, className: "text-success" },
  { outcome: "skipped", glyph: dashGlyph, className: "text-ink-faint" },
];

export function CheckTally({ run }: { readonly run: readonly EventView[] }) {
  if (!mixedOutcomes(run)) {
    return null;
  }
  const outcomes = run.map(checkOutcome);
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs/4 tabular-nums">
      {TALLY.map(({ outcome, glyph, className }) => {
        const count = outcomes.filter((each) => each === outcome).length;
        return count === 0 ? null : (
          <span
            className={cn("flex items-center gap-0.5", className)}
            key={outcome}
            title={`${count} ${outcome}`}
          >
            <Icon glyph={glyph} size={12} />
            {count}
          </span>
        );
      })}
    </span>
  );
}
