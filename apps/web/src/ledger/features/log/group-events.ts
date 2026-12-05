import type { EventChain, EventView } from "@/ledger/api/contract/event";
import { dayLabel } from "@/ledger/lib/format-time";

const DAY = 24 * 60 * 60_000;

const label = (iso: string): string => {
  const yesterday = new Date(Date.now() - DAY).toDateString();
  return new Date(iso).toDateString() === yesterday
    ? "Yesterday"
    : dayLabel(iso);
};

export type LogItem =
  | { readonly kind: "day"; readonly label: string }
  | {
      readonly kind: "chain";
      readonly chain?: EventChain;
      readonly count: number;
    }
  | { readonly kind: "event"; readonly event: EventView };

export const groupEvents = (events: readonly EventView[]): LogItem[] => {
  const items: LogItem[] = [];
  let current = "";
  for (const event of events) {
    const next = label(event.occurredAt);
    if (next !== current) {
      current = next;
      items.push({ kind: "day", label: next });
    }
    items.push({ kind: "event", event });
  }
  return items;
};

const UNCHAINED = "";

export const groupByChain = (events: readonly EventView[]): LogItem[] => {
  const groups = new Map<string, EventView[]>();
  for (const event of events) {
    const id = event.chain?.id ?? UNCHAINED;
    const group = groups.get(id);
    if (group) {
      group.push(event);
    } else {
      groups.set(id, [event]);
    }
  }
  const unchained = groups.get(UNCHAINED);
  groups.delete(UNCHAINED);
  return [...groups.values(), ...(unchained ? [unchained] : [])].flatMap(
    (group): LogItem[] => [
      { kind: "chain", chain: group[0]?.chain, count: group.length },
      ...group.map((event) => ({ kind: "event" as const, event })),
    ]
  );
};

export const itemKey = (item: LogItem): string => {
  if (item.kind === "day") {
    return `day:${item.label}`;
  }
  if (item.kind === "chain") {
    return `chain:${item.chain?.id ?? UNCHAINED}`;
  }
  return item.event.id;
};
