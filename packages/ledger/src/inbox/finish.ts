import type { News } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { BoardState } from "../schema/work";

export interface Finish {
  readonly event: LedgerEvent;
  readonly news: News;
  readonly pr?: number;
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

export const isReopen = (before: BoardState | undefined, board: BoardState) =>
  before !== undefined &&
  NEWS[before] !== undefined &&
  NEWS[board] === undefined;

export interface Telling {
  readonly finish?: Finish;
  readonly reopened?: LedgerEvent;
  readonly told?: LedgerEvent;
}

type Moment =
  | { readonly _tag: "finish"; readonly finish: Finish; readonly seq: number }
  | {
      readonly _tag: "post" | "reopen";
      readonly event: LedgerEvent;
      readonly seq: number;
    };

const keepsLive = (state: Telling, next: Finish) =>
  state.told === undefined &&
  state.finish?.news === "live" &&
  next.news === "rollingOut";

const step = (state: Telling, next: Moment): Telling => {
  if (next._tag === "finish") {
    const settled = state.told !== undefined && state.reopened === undefined;
    return settled || keepsLive(state, next.finish)
      ? state
      : { finish: next.finish };
  }
  if (state.finish === undefined) {
    return state;
  }
  if (next._tag === "post") {
    return state.told ? state : { ...state, told: next.event };
  }
  if (state.told === undefined) {
    return {};
  }
  return state.reopened ? state : { ...state, reopened: next.event };
};

export const tellingOf = (
  after: number,
  finishes: readonly Finish[],
  reopens: readonly LedgerEvent[],
  posts: readonly LedgerEvent[]
): Telling =>
  [
    ...finishes.map((finish) => ({
      _tag: "finish" as const,
      finish,
      seq: finish.event.seq,
    })),
    ...reopens.map((event) => ({
      _tag: "reopen" as const,
      event,
      seq: event.seq,
    })),
    ...posts.map((event) => ({ _tag: "post" as const, event, seq: event.seq })),
  ]
    .filter(({ seq }) => seq > after)
    .sort((a, b) => a.seq - b.seq)
    .reduce(step, {});
