import type { Position } from "./cursor";
import type { EventRow } from "./event-columns";
import type { OpenedEvent } from "./event-reader";

export interface Taken {
  readonly items: readonly OpenedEvent[];
  readonly next: Position | undefined;
}

const positionOf = (row: EventRow): Position => ({
  at: row.occurred_at.getTime(),
  id: row.id,
});

export const take = (
  rows: readonly EventRow[],
  accepted: readonly OpenedEvent[],
  need: number
): Taken => {
  if (accepted.length > need) {
    const items = accepted.slice(0, need);
    const last = rows.find((row) => row.id === items.at(-1)?.event.id);
    return { items, next: last && positionOf(last) };
  }
  const last = rows.at(-1);
  return {
    items: accepted,
    next: rows.length > need && last ? positionOf(last) : undefined,
  };
};
