import { takeFirst } from "../server/failure-queue";
import { type Chaos, makeChaos } from "./chaos/chaos";
import type { Envelope } from "./http/events";
import type { Params } from "./http/params";
import {
  type CdnFaults,
  type FakePacing,
  makeCdnFaults,
} from "./messages/cdn-faults";

export type RateLimit =
  | {
      readonly kind: "calls";
      readonly remaining: number;
      readonly retryAfterSeconds: number;
    }
  | { readonly kind: "until"; readonly untilMillis: number };

export interface FakeRequestLog {
  readonly at: number;
  readonly method: string;
  readonly params: Params;
  readonly tokenUserId: string | undefined;
}

interface Failure {
  readonly error?: string;
  readonly method: string;
  readonly status: number;
}

interface HistoryThrottle {
  readonly intervalMs: number;
  readonly lastCallAt: Map<string, number>;
  readonly maxObjects: number;
}

export interface Harness {
  readonly cdn: CdnFaults;
  readonly chaos: Chaos;
  deduplicatePosts: boolean;
  readonly emitted: Envelope[];
  readonly failures: Failure[];
  fileLatencyMs: number;
  latencyMs: number;
  readonly limits: Map<string, RateLimit>;
  readonly pacing: Map<string, FakePacing>;
  readonly requests: FakeRequestLog[];
  throttle: HistoryThrottle | undefined;
}

const UNLISTED_METHODS: ReadonlySet<string> = new Set([
  "conversations.history",
  "conversations.replies",
]);

export const unlistedThrottle = (): HistoryThrottle => ({
  intervalMs: 60_000,
  lastCallAt: new Map(),
  maxObjects: 15,
});

const ANY_METHOD = "*";

export const makeHarness = (): Harness => ({
  cdn: makeCdnFaults(),
  chaos: makeChaos(),
  emitted: [],
  failures: [],
  fileLatencyMs: 0,
  latencyMs: 0,
  limits: new Map(),
  pacing: new Map(),
  requests: [],
  throttle: undefined,
  deduplicatePosts: true,
});

export type ThrottleVerdict =
  | { readonly _tag: "Open" }
  | { readonly _tag: "Clamped"; readonly maxObjects: number }
  | { readonly _tag: "Wait"; readonly retryAfterSeconds: number };

export const throttleFor = (
  harness: Harness,
  method: string,
  now: number
): ThrottleVerdict => {
  const throttle = harness.throttle;
  if (throttle === undefined || !UNLISTED_METHODS.has(method)) {
    return { _tag: "Open" };
  }
  const last = throttle.lastCallAt.get(method);
  if (last !== undefined && now - last < throttle.intervalMs) {
    return {
      _tag: "Wait",
      retryAfterSeconds: Math.ceil((last + throttle.intervalMs - now) / 1000),
    };
  }
  throttle.lastCallAt.set(method, now);
  return { _tag: "Clamped", maxObjects: throttle.maxObjects };
};

const retryAfterOf = (
  limits: Map<string, RateLimit>,
  key: string,
  now: number
) => {
  const limit = limits.get(key);
  if (limit === undefined) {
    return;
  }
  if (limit.kind === "until") {
    if (now < limit.untilMillis) {
      return Math.ceil((limit.untilMillis - now) / 1000);
    }
    limits.delete(key);
    return;
  }
  if (limit.remaining <= 1) {
    limits.delete(key);
  } else {
    limits.set(key, { ...limit, remaining: limit.remaining - 1 });
  }
  return limit.retryAfterSeconds;
};

export const rateLimitedFor = (harness: Harness, method: string, now: number) =>
  retryAfterOf(harness.limits, method, now) ??
  retryAfterOf(harness.limits, ANY_METHOD, now);

export const takeFailure = (harness: Harness, method: string) =>
  takeFirst(
    harness.failures,
    (failure) => failure.method === method || failure.method === ANY_METHOD
  );
