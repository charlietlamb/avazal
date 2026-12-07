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

export const collapseRepeats = (
  events: readonly EventView[],
  keyOf: (event: EventView) => string
): TimelineEntry[] =>
  events
    .reduce<EventView[][]>((runs, event) => {
      const last = runs.at(-1);
      if (last?.[0] && keyOf(last[0]) === keyOf(event)) {
        last.push(event);
      } else {
        runs.push([event]);
      }
      return runs;
    }, [])
    .flatMap(hiddenEntries);

export const entryKey = (entry: TimelineEntry) =>
  entry.kind === "event" ? entry.event.id : `run:${entry.events[0]?.id}`;

export const entryIndexOf = (
  entries: readonly TimelineEntry[],
  id: string | undefined
) =>
  entries.findIndex((entry) =>
    entry.kind === "event"
      ? entry.event.id === id
      : entry.events.some((event) => event.id === id)
  );

export const repeatKey = (event: EventView) =>
  [event.actor, event.type, event.title, event.text].join("\n");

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
