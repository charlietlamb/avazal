import type { EventView } from "@/ledger/api/contract/event";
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

export const itemKey = (item: LogItem): string =>
  item.kind === "day" ? `day:${item.label}` : item.event.id;
