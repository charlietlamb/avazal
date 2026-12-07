import { cn } from "@avazal/ui/lib/utils";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  TIMELINE_BODY,
  TIMELINE_ROW,
} from "@/ledger/features/timeline/timeline-step";

const omittedLabel = (count: number, open: boolean) =>
  `${open ? "Hide" : "Show"} ${count} earlier ${count === 1 ? "event" : "events"}`;

export function TimelineOmitted({
  count,
  open,
  loading,
  onToggle,
  onIntent,
}: {
  readonly count: number;
  readonly open: boolean;
  readonly loading: boolean;
  readonly onToggle: () => void;
  readonly onIntent: () => void;
}) {
  return (
    <li className="flex">
      <div className="w-21 shrink-0 max-sm:hidden" />
      <div aria-hidden className="flex w-5 shrink-0 justify-center">
        <div className="w-px bg-line-strong" />
      </div>
      <div className={TIMELINE_BODY}>
        <button
          aria-busy={loading}
          aria-expanded={open}
          className={cn(
            TIMELINE_ROW,
            "group gap-1.5 text-ink-muted text-sm/5 hover:text-ink focus-visible:text-ink aria-busy:cursor-progress"
          )}
          onClick={onToggle}
          onFocus={onIntent}
          onPointerEnter={onIntent}
          type="button"
        >
          <Icon
            className={cn(
              "text-icon transition-transform ease-out group-hover:text-ink motion-reduce:transition-none",
              open && "rotate-90"
            )}
            glyph={chevronRightGlyph}
            size={12}
          />
          {omittedLabel(count, open)}
        </button>
      </div>
    </li>
  );
}
