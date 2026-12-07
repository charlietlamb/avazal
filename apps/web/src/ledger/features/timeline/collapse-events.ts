import type { EventView } from "@/ledger/api/contract/event";
import { checkedSha } from "@/ledger/features/timeline/check-outcome";
import { deployKey } from "@/ledger/features/timeline/deploy-outcome";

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

const checksKey = (event: EventView) => {
  const sha = checkedSha(event);
  return sha === undefined ? undefined : `checks\n${sha}`;
};

const runKey = (event: EventView) => checksKey(event) ?? deployKey(event);

export const repeatKey = (event: EventView) =>
  runKey(event) ??
  [event.actor, event.type, event.title, event.text].join("\n");

export const phraseKey = (event: EventView) =>
  runKey(event) ?? [event.actor, event.type, event.subject].join("\n");

export const gatherRuns = (
  events: readonly EventView[],
  keyOf: (event: EventView) => string | undefined = runKey
): EventView[] => {
  const keys = events.map(keyOf);
  const lastAt = new Map(
    keys.flatMap((key, index) => (key === undefined ? [] : [[key, index]]))
  );
  const runs = Map.groupBy(events, (_, index) => keys[index]);
  return events.flatMap((event, index) => {
    const key = keys[index];
    if (key === undefined) {
      return [event];
    }
    return lastAt.get(key) === index ? (runs.get(key) ?? []) : [];
  });
};

const splitAround = (
  events: readonly EventView[],
  eventId: string
): TimelineEntry[] => {
  const at = events.findIndex((event) => event.id === eventId);
  const event = events[at];
  return event
    ? [
        ...hiddenEntries(events.slice(0, at)),
        { kind: "event", event },
        ...hiddenEntries(events.slice(at + 1)),
      ]
    : [{ kind: "run", events }];
};

export const keepVisible = (
  entries: readonly TimelineEntry[],
  eventId: string
): TimelineEntry[] =>
  entries.flatMap((entry) =>
    entry.kind === "run" ? splitAround(entry.events, eventId) : [entry]
  );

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
