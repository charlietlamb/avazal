import type { News } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { BoardState } from "../schema/work";

export interface Finish {
  readonly event: LedgerEvent;
  readonly news: News;
}

const NEWS: Partial<Record<BoardState, readonly [News, News]>> = {
  shipped: ["rollingOut", "live"],
  closed: ["wontShip", "wontShip"],
  canceled: ["wontShip", "wontShip"],
};

export const finishOf = (
  board: BoardState,
  event: LedgerEvent,
  deployed: boolean
): Finish | undefined => {
  const news = NEWS[board]?.[Number(deployed)];
  return news && { event, news };
};

export const latestFinish = (
  finishes: readonly Finish[],
  after: number,
  reopens: readonly LedgerEvent[]
): Finish | undefined => {
  const since = finishes.filter(({ event }) => event.seq > after);
  const last = since.at(-1);
  if (last?.news !== "rollingOut") {
    return last;
  }
  const from = Math.max(
    after,
    ...reopens.filter(({ seq }) => seq < last.event.seq).map(({ seq }) => seq),
    ...since
      .filter(({ news }) => news === "wontShip")
      .map(({ event }) => event.seq)
  );
  return (
    since.findLast(({ news, event }) => news === "live" && event.seq > from) ??
    last
  );
};
