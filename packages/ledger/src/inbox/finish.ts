import { Option } from "effect";
import type { News } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { BoardState } from "../schema/work";

export interface Finish {
  readonly event: LedgerEvent;
  readonly news: News;
}

const NEWS: Partial<Record<BoardState, News>> = {
  shipped: "rollingOut",
  closed: "wontShip",
  canceled: "wontShip",
};

const newsOf = (board: BoardState, deployed: boolean) =>
  board === "shipped" && deployed ? "live" : NEWS[board];

export const finishOf = (
  board: BoardState,
  event: LedgerEvent,
  deployed: boolean
): Option.Option<Finish> =>
  Option.map(Option.fromNullable(newsOf(board, deployed)), (news) => ({
    event,
    news,
  }));
