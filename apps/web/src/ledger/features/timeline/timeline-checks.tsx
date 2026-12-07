import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { useEventRow } from "@/ledger/features/event/use-event-row";
import { useExpandRun } from "@/ledger/features/event/use-expand-run";
import {
  checkItems,
  checksPhrase,
} from "@/ledger/features/timeline/check-list";
import { checkedSha } from "@/ledger/features/timeline/check-outcome";
import { CheckTally } from "@/ledger/features/timeline/check-tally";
import { TimelineCheckRow } from "@/ledger/features/timeline/timeline-check-row";
import {
  TIMELINE_ROW,
  TimelineStep,
} from "@/ledger/features/timeline/timeline-step";
import { TimelineSummary } from "@/ledger/features/timeline/timeline-summary";

export function TimelineChecks({
  run,
  events,
  first,
  last,
  terminal,
}: {
  readonly run: readonly [EventView, ...EventView[]];
  readonly events: readonly EventView[];
  readonly first: boolean;
  readonly last: boolean;
  readonly terminal?: ChainState;
}) {
  const latest = run.at(-1) ?? run[0];
  const items = checkItems(run);
  const [open, setOpen] = useState(() =>
    items.some(({ outcome }) => outcome === "failed")
  );
  const row = useEventRow(open ? [] : run.map(({ id }) => id));
  const expand = useExpandRun(latest, () => setOpen(true));
  return (
    <TimelineStep event={latest} first={first} last={last} terminal={terminal}>
      <button
        aria-expanded={open}
        className={cn(TIMELINE_ROW, "group", row.className)}
        onClick={open ? () => setOpen(false) : expand}
        ref={row.ref}
        type="button"
      >
        <TimelineSummary
          event={latest}
          events={events}
          segments={checksPhrase(items, checkedSha(latest))}
        />
        <span className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          <CheckTally outcomes={items.map(({ outcome }) => outcome)} />
          <Icon
            className={cn(
              "text-icon transition-transform ease-out group-hover:text-ink motion-reduce:transition-none",
              open && "rotate-90"
            )}
            glyph={chevronRightGlyph}
            size={12}
          />
        </span>
      </button>
      {open ? (
        <ul
          aria-label="Checks"
          className="mt-1 flex flex-col rounded-md px-1.5 py-1.5 shadow-[inset_0_0_0_1px_var(--color-border)]"
        >
          {items.map((item) => (
            <TimelineCheckRow item={item} key={item.key} />
          ))}
        </ul>
      ) : null}
    </TimelineStep>
  );
}
