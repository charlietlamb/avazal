import type { EventView } from "@/ledger/api/contract/event";
import { recordingRunKeys } from "@/ledger/features/log/recording-run";
import {
  collapseRepeats,
  entryKey,
  gatherRuns,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { deployKey } from "@/ledger/features/timeline/deploy-outcome";
import type { Run } from "@/ledger/features/timeline/use-open-runs";
import { dayLabel } from "@/ledger/lib/format-time";

const DAY = 24 * 60 * 60_000;

const labeller = () => {
  const yesterday = new Date(Date.now() - DAY).toDateString();
  const labels = new Map<string, string>();
  return (iso: string): string => {
    const day = new Date(iso).toDateString();
    let label = labels.get(day);
    if (label === undefined) {
      label = day === yesterday ? "Yesterday" : dayLabel(iso);
      labels.set(day, label);
    }
    return label;
  };
};

export type LogItem =
  | { readonly kind: "day"; readonly label: string }
  | { readonly kind: "event"; readonly event: EventView }
  | { readonly kind: "run"; readonly events: Run; readonly open?: boolean };

const logKey = (event: EventView) =>
  [event.sourceId, event.chain?.id, repeatKey(event)].join("\n");

const fold = (events: readonly EventView[]): LogItem[] => {
  const recording = recordingRunKeys(events);
  return collapseRepeats(
    gatherRuns(events.toReversed(), deployKey).toReversed(),
    (event) => recording.get(event.id) ?? logKey(event)
  );
};

const bucket = (
  events: readonly EventView[],
  keyOf: (event: EventView) => string
) => {
  const groups = new Map<string, EventView[]>();
  for (const event of events) {
    const key = keyOf(event);
    const group = groups.get(key);
    if (group) {
      group.push(event);
    } else {
      groups.set(key, [event]);
    }
  }
  return groups;
};

export const groupEvents = (events: readonly EventView[]): LogItem[] => {
  const label = labeller();
  return [...bucket(events, (event) => label(event.occurredAt))].flatMap(
    ([day, group]): LogItem[] => [{ kind: "day", label: day }, ...fold(group)]
  );
};

export const openRuns = (
  items: readonly LogItem[],
  isOpen: (run: Run) => boolean
): LogItem[] =>
  items.flatMap((item): LogItem[] =>
    item.kind === "run" && isOpen(item.events)
      ? [
          { ...item, open: true },
          ...item.events.map((event) => ({ kind: "event" as const, event })),
        ]
      : [item]
  );

export const itemHolds = (item: LogItem, id: string | undefined) => {
  if (item.kind === "event") {
    return item.event.id === id;
  }
  return (
    item.kind === "run" &&
    !item.open &&
    item.events.some((event) => event.id === id)
  );
};

export const navEvents = (
  items: readonly LogItem[],
  openId: string | undefined
): EventView[] =>
  items.flatMap((item) => {
    if (item.kind === "event") {
      return [item.event];
    }
    if (item.kind !== "run" || item.open) {
      return [];
    }
    const shown =
      item.events.find((event) => event.id === openId) ?? item.events[0];
    return shown ? [shown] : [];
  });

export const itemKey = (item: LogItem): string => {
  if (item.kind === "day") {
    return `day:${item.label}`;
  }
  return entryKey(item);
};
