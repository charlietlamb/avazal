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
