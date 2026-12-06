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
  after: number
): Finish | undefined => {
  const since = finishes.filter(({ event }) => event.seq > after);
  const last = since.at(-1);
  const shipped = since.slice(
    since.findLastIndex(({ news }) => news === "wontShip") + 1
  );
  return last?.news === "rollingOut"
    ? (shipped.findLast(({ news }) => news === "live") ?? last)
    : last;
};
