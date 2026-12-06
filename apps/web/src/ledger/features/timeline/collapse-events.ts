import type { EventView } from "@/ledger/api/contract/event";

export type TimelineEntry =
  | { readonly kind: "event"; readonly event: EventView }
  | { readonly kind: "run"; readonly events: readonly EventView[] };

export interface CollapseOptions {
  readonly keepAfterSeq: number;
  readonly keepFirst: number;
}

const SHORTEST_RUN = 2;

const flush = (hidden: readonly EventView[]): TimelineEntry[] =>
  hidden.length >= SHORTEST_RUN
    ? [{ kind: "run", events: hidden }]
    : hidden.map((event) => ({ kind: "event", event }));

export const collapseEvents = (
  events: readonly EventView[],
  { keepFirst, keepAfterSeq }: CollapseOptions
): TimelineEntry[] => {
  const entries: TimelineEntry[] = [];
  let hidden: EventView[] = [];
  for (const [index, event] of events.entries()) {
    if (index < keepFirst || event.seq > keepAfterSeq) {
      entries.push(...flush(hidden), { kind: "event", event });
      hidden = [];
    } else {
      hidden.push(event);
    }
  }
  return [...entries, ...flush(hidden)];
};
