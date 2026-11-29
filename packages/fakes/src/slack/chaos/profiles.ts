import type { FakeChaos } from "./chaos";

export const CHAOS_PROFILES = {
  calm: {},
  slow: { latencyMs: 1500, jitterMs: 500 },
  glacial: { latencyMs: 4000, jitterMs: 1000 },
  jittery: { jitterMs: 2500 },
  "rate-limited": { rateLimitRate: 0.3, retryAfterSeconds: 2 },
  flaky: { errorRate: 0.25 },
  timeouts: { timeoutRate: 0.15, timeoutMs: 15_000 },
  "partial-pages": { pageLimit: 3 },
  "event-chaos": {
    dropEventRate: 0.2,
    duplicateEventRate: 0.3,
    staleEventRate: 0.2,
    eventDelayMs: 1500,
  },
  revoked: { revokeAfterCalls: 25 },
  storm: {
    latencyMs: 800,
    jitterMs: 800,
    rateLimitRate: 0.15,
    errorRate: 0.1,
    pageLimit: 5,
    duplicateEventRate: 0.2,
  },
} as const satisfies Record<string, FakeChaos>;

export type ChaosProfileName = keyof typeof CHAOS_PROFILES;

export const isChaosProfile = (name: string): name is ChaosProfileName =>
  Object.hasOwn(CHAOS_PROFILES, name);
