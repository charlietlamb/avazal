import type { Params } from "./params";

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

export interface Harness {
  readonly failures: Failure[];
  latencyMs: number;
  readonly limits: Map<string, RateLimit>;
  readonly requests: FakeRequestLog[];
}

const ANY_METHOD = "*";

export const makeHarness = (): Harness => ({
  failures: [],
  latencyMs: 0,
  limits: new Map(),
  requests: [],
});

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

export const takeFailure = (harness: Harness, method: string) => {
  const index = harness.failures.findIndex(
    (failure) => failure.method === method || failure.method === ANY_METHOD
  );
  if (index < 0) {
    return;
  }
  const [failure] = harness.failures.splice(index, 1);
  return failure;
};
