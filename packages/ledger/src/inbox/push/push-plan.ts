import { Array as Arr, DateTime, Duration, Either } from "effect";
import type { InboxItem } from "../../schema/inbox";

export type Pushable = Pick<InboxItem, "ask" | "lastAskedAt" | "own" | "place">;

export const PUSH_REASON = "inbox.realtime";

const SETTLE = Duration.toMillis(Duration.minutes(1));

export interface PushState {
  readonly now: number;
  readonly quietUntil?: number | undefined;
}

export const HOLD_REASONS = [
  "muted",
  "own_work",
  "slack_already_notified",
  "quiet",
  "too_fresh",
  "awaiting_answer",
] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export const PASSING_HOLDS: readonly HoldReason[] = [
  "quiet",
  "too_fresh",
  "awaiting_answer",
];

export const RETRY_AFTER = [1, 5, 30].map((minutes) =>
  Duration.toMillis(Duration.minutes(minutes))
);

export interface Held<A> {
  readonly item: A;
  readonly reason: HoldReason;
}

export interface PushHistory {
  readonly claimed: ReadonlySet<string>;
  readonly muted: ReadonlySet<string>;
  readonly settling: ReadonlySet<string>;
}

const holdOf = (
  { ask, lastAskedAt, own, place }: Pushable,
  { muted, settling }: PushHistory,
  { now, quietUntil = 0 }: PushState
): HoldReason | undefined => {
  if (muted.has(ask)) {
    return "muted";
  }
  if (own) {
    return "own_work";
  }
  if (place.source === "slack") {
    return "slack_already_notified";
  }
  if (now - DateTime.toEpochMillis(lastAskedAt) < SETTLE) {
    return "too_fresh";
  }
  if (settling.has(ask)) {
    return "awaiting_answer";
  }
  return quietUntil > now ? "quiet" : undefined;
};

export const planPushes = <A extends Pushable>(
  items: readonly A[],
  history: PushHistory,
  state: PushState
) => {
  const [held, send] = Arr.partitionMap(
    items.filter(({ ask }) => !history.claimed.has(ask)),
    (item) => {
      const reason = holdOf(item, history, state);
      return reason === undefined
        ? Either.right(item)
        : Either.left<Held<A>>({ item, reason });
    }
  );
  return { held, send };
};
