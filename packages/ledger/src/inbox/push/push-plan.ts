import { DateTime, Duration } from "effect";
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

export interface PushPlan<A> {
  readonly digest?: readonly A[];
  readonly realtime: readonly A[];
}

export const pushReason = (mode: PushMode) => `inbox.${mode}`;

export interface PushHistory {
  readonly claimed: ReadonlySet<string>;
  readonly muted: ReadonlySet<string>;
}

export const pendingPushes = <A extends Pick<Pushable, "ask">>(
  items: readonly A[],
  { claimed, muted }: PushHistory
) => items.filter(({ ask }) => !(claimed.has(ask) || muted.has(ask)));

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

export const planPushes = <A extends Pushable>(
  items: readonly A[],
  state: PushState,
  policy: PushPolicy = DEFAULT_POLICY
): PushPlan<A> => {
  const age = (item: A) => state.now - DateTime.toEpochMillis(item.lastAskedAt);
  const open =
    (state.quietUntil ?? 0) <= state.now &&
    state.realtimeLastHour < policy.realtimePerHour;
  const realtime = open
    ? items.filter(
        (item) =>
          pushModeOf(item) === "realtime" &&
          age(item) >= Duration.toMillis(policy.settle) &&
          age(item) <= Duration.toMillis(policy.stale)
      )
    : [];
  if (!digestDue(state, policy.digestHour)) {
    return { realtime };
  }
  const sent = new Set(realtime.map(({ ask }) => ask));
  return { realtime, digest: items.filter(({ ask }) => !sent.has(ask)) };
};
