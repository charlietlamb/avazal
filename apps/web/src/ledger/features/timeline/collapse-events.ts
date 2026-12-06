import type { EventView } from "@/ledger/api/contract/event";

export type TimelineEntry =
  | { readonly kind: "event"; readonly event: EventView }
  | { readonly kind: "run"; readonly events: readonly EventView[] };

export interface CollapseOptions {
  readonly keepFirst: number;
  readonly keepLast: number;
}

const SHORTEST_RUN = 2;

export const hiddenEntries = (hidden: readonly EventView[]): TimelineEntry[] =>
  hidden.length >= SHORTEST_RUN
    ? [{ kind: "run", events: hidden }]
    : hidden.map((event) => ({ kind: "event", event }));

export const collapseEvents = (
  events: readonly EventView[],
  { keepFirst, keepLast }: CollapseOptions
): TimelineEntry[] => {
  const tail = Math.max(keepFirst, events.length - Math.max(keepLast, 1));
  return [
    ...events
      .slice(0, keepFirst)
      .map((event) => ({ kind: "event", event }) as const),
    ...hiddenEntries(events.slice(keepFirst, tail)),
    ...events.slice(tail).map((event) => ({ kind: "event", event }) as const),
  ];
};
