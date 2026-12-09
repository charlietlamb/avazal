import { Array as Arr, DateTime, Duration } from "effect";
import type { InboxItem } from "../../schema/inbox";

export type PushMode = "realtime" | "digest";

export type Pushable = Pick<
  InboxItem,
  "ask" | "reason" | "shownAs" | "lastAskedAt"
>;

export interface PushPolicy {
  readonly digestHour: number;
  readonly realtimePerHour: number;
  readonly settle: Duration.Duration;
  readonly stale: Duration.Duration;
}

export const DEFAULT_POLICY: PushPolicy = {
  digestHour: 9,
  realtimePerHour: 3,
  settle: Duration.minutes(1),
  stale: Duration.hours(6),
};

export interface PushState {
  readonly digestedAt?: number | undefined;
  readonly now: number;
  readonly quietUntil?: number | undefined;
  readonly realtimeLastHour: number;
  readonly zone: string;
}

export const HOLD_REASONS = [
  "muted",
  "quiet",
  "rate_limited",
  "too_fresh",
  "awaiting_answer",
  "stale",
  "awaiting_digest",
] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];

export interface Held<A> {
  readonly item: A;
  readonly reason: HoldReason;
}

export const awaitingSettlement = ({ reason }: Held<unknown>): boolean =>
  reason === "too_fresh" || reason === "awaiting_answer";

export interface PushPlan<A> {
  readonly digest?: readonly A[];
  readonly held: readonly Held<A>[];
  readonly realtime: readonly A[];
}

export const pushReason = (mode: PushMode) => `inbox.${mode}`;

export interface PushHistory {
  readonly claimed: ReadonlySet<string>;
  readonly muted: ReadonlySet<string>;
  readonly settling: ReadonlySet<string>;
}

export const pushModeOf = ({ reason, shownAs }: Pushable): PushMode =>
  reason === "mention" || shownAs === "decide" ? "realtime" : "digest";

const localParts = (at: number, zone: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((found) => found.type === type)?.value ?? "";
  return {
    day: `${part("year")}-${part("month")}-${part("day")}`,
    hour: Number(part("hour")),
  };
};

export const digestDue = (
  { now, zone, digestedAt }: Pick<PushState, "now" | "zone" | "digestedAt">,
  digestHour: number
) => {
  const today = localParts(now, zone);
  return (
    today.hour >= digestHour &&
    (digestedAt === undefined || localParts(digestedAt, zone).day !== today.day)
  );
};

const holdOf = (
  item: Pushable,
  state: PushState,
  policy: PushPolicy,
  settling: ReadonlySet<string>
): HoldReason | undefined => {
  const age = state.now - DateTime.toEpochMillis(item.lastAskedAt);
  if (age < Duration.toMillis(policy.settle)) {
    return "too_fresh";
  }
  if (settling.has(item.ask)) {
    return "awaiting_answer";
  }
  if (pushModeOf(item) === "digest") {
    return "awaiting_digest";
  }
  if ((state.quietUntil ?? 0) > state.now) {
    return "quiet";
  }
  if (state.realtimeLastHour >= policy.realtimePerHour) {
    return "rate_limited";
  }
  return age > Duration.toMillis(policy.stale) ? "stale" : undefined;
};

export const planPushes = <A extends Pushable>(
  items: readonly A[],
  { claimed, muted, settling }: PushHistory,
  state: PushState,
  policy: PushPolicy = DEFAULT_POLICY
): PushPlan<A> => {
  const open = items.filter(({ ask }) => !claimed.has(ask));
  const pending = open.filter(({ ask }) => !muted.has(ask));
  const mutedHolds = open
    .filter(({ ask }) => muted.has(ask))
    .map((item): Held<A> => ({ item, reason: "muted" }));
  const decided = pending.map((item) => ({
    item,
    reason: holdOf(item, state, policy, settling),
  }));
  const realtime = decided
    .filter(({ reason }) => reason === undefined)
    .map(({ item }) => item);
  const held = decided.flatMap(({ item, reason }) =>
    reason === undefined ? [] : [{ item, reason }]
  );
  if (digestDue(state, policy.digestHour)) {
    const [eligible, deferred] = Arr.partition(held, awaitingSettlement);
    if (eligible.length > 0 || deferred.length === 0) {
      return {
        realtime,
        digest: eligible.map(({ item }) => item),
        held: [...mutedHolds, ...deferred],
      };
    }
  }
  return { realtime, held: [...mutedHolds, ...held] };
};
