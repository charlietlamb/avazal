import { DateTime, Order } from "effect";
import type { News } from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { BoardState } from "../schema/work";

export interface Finish {
  readonly confirmedProduction?: true;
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
  | { readonly _tag: "finish"; readonly finish: Finish }
  | { readonly _tag: "post" | "reopen"; readonly event: LedgerEvent };

type EventTime = Pick<LedgerEvent, "occurredAt" | "seq">;

export const byEventTime: Order.Order<EventTime> = Order.combine(
  Order.mapInput(DateTime.Order, (event: EventTime) => event.occurredAt),
  Order.mapInput(Order.number, (event: EventTime) => event.seq)
);

const eventOf = (moment: Moment) =>
  moment._tag === "finish" ? moment.finish.event : moment.event;

const inTime = Order.mapInput(byEventTime, eventOf);

const keepsLive = (state: Telling, next: Finish) =>
  state.told === undefined &&
  state.finish?.news === "live" &&
  next.news === "rollingOut";

const step = (state: Telling, next: Moment, firstFinish: boolean): Telling => {
  if (next._tag === "finish") {
    const settled = state.told !== undefined && state.reopened === undefined;
    return settled ||
      (firstFinish && state.finish !== undefined) ||
      keepsLive(state, next.finish)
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
  after: LedgerEvent,
  finishes: readonly Finish[],
  reopens: readonly LedgerEvent[],
  posts: readonly LedgerEvent[],
  firstFinish = false
): Telling =>
  [
    ...finishes.map((finish): Moment => ({ _tag: "finish", finish })),
    ...reopens.map((event): Moment => ({ _tag: "reopen", event })),
    ...posts.map((event): Moment => ({ _tag: "post", event })),
  ]
    .filter((moment) => Order.greaterThan(byEventTime)(eventOf(moment), after))
    .sort(inTime)
    .reduce<Telling>((state, next) => step(state, next, firstFinish), {});
