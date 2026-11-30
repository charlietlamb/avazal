import { type SeededRandom, seededRandom } from "../../server/seeded-random";

export interface FakeChaos {
  readonly dropEventRate?: number;
  readonly duplicateEventRate?: number;
  readonly errorRate?: number;
  readonly eventDelayMs?: number;
  readonly jitterMs?: number;
  readonly latencyMs?: number;
  readonly methods?: readonly string[];
  readonly pageLimit?: number;
  readonly rateLimitRate?: number;
  readonly retryAfterSeconds?: number;
  readonly revokeAfterCalls?: number;
  readonly seed?: number;
  readonly staleEventRate?: number;
  readonly timeoutMs?: number;
  readonly timeoutRate?: number;
}

export interface ChaosStats {
  calls: number;
  delayedEvents: number;
  droppedEvents: number;
  duplicatedEvents: number;
  errors: number;
  rateLimited: number;
  revoked: number;
  staleEvents: number;
  timeouts: number;
}

export interface Chaos {
  config: FakeChaos;
  random: SeededRandom;
  stats: ChaosStats;
}

export type MethodFault =
  | { readonly _tag: "None"; readonly delayMs: number }
  | {
      readonly _tag: "Status";
      readonly delayMs: number;
      readonly status: 500 | 502;
    }
  | {
      readonly _tag: "RateLimited";
      readonly delayMs: number;
      readonly retryAfterSeconds: number;
    }
  | { readonly _tag: "Timeout"; readonly delayMs: number };

export interface EventFate {
  readonly copies: number;
  readonly delayMs: number;
  readonly replay: boolean;
}

const DEFAULT_SEED = 1;
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRY_AFTER_SECONDS = 1;

const emptyStats = (): ChaosStats => ({
  calls: 0,
  delayedEvents: 0,
  droppedEvents: 0,
  duplicatedEvents: 0,
  errors: 0,
  rateLimited: 0,
  revoked: 0,
  staleEvents: 0,
  timeouts: 0,
});

export const makeChaos = (config: FakeChaos = {}): Chaos => ({
  config,
  random: seededRandom(config.seed ?? DEFAULT_SEED),
  stats: emptyStats(),
});

export const configureChaos = (chaos: Chaos, config: FakeChaos) => {
  chaos.config = config;
  chaos.random = seededRandom(config.seed ?? DEFAULT_SEED);
  chaos.stats = emptyStats();
};

const affects = (config: FakeChaos, method: string) =>
  config.methods === undefined || config.methods.includes(method);

const hit = (chaos: Chaos, rate: number | undefined) =>
  chaos.random.chance(rate ?? 0);

const delayOf = (chaos: Chaos) =>
  (chaos.config.latencyMs ?? 0) +
  Math.round(chaos.random.next() * (chaos.config.jitterMs ?? 0));

export const methodFault = (chaos: Chaos, method: string): MethodFault => {
  const { config, stats } = chaos;
  if (!affects(config, method)) {
    return { _tag: "None", delayMs: 0 };
  }
  stats.calls += 1;
  const delayMs = delayOf(chaos);
  if (hit(chaos, config.timeoutRate)) {
    stats.timeouts += 1;
    return { _tag: "Timeout", delayMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS };
  }
  if (hit(chaos, config.rateLimitRate)) {
    stats.rateLimited += 1;
    return {
      _tag: "RateLimited",
      delayMs,
      retryAfterSeconds:
        config.retryAfterSeconds ?? DEFAULT_RETRY_AFTER_SECONDS,
    };
  }
  if (hit(chaos, config.errorRate)) {
    stats.errors += 1;
    return {
      _tag: "Status",
      delayMs,
      status: chaos.random.chance(0.5) ? 500 : 502,
    };
  }
  return { _tag: "None", delayMs };
};

export const chaosPageLimit = (chaos: Chaos, method: string) =>
  affects(chaos.config, method) ? chaos.config.pageLimit : undefined;

export const revokeDue = (chaos: Chaos) => {
  const { revokeAfterCalls } = chaos.config;
  if (
    revokeAfterCalls === undefined ||
    chaos.stats.revoked > 0 ||
    chaos.stats.calls < revokeAfterCalls
  ) {
    return false;
  }
  chaos.stats.revoked += 1;
  return true;
};

export const eventFate = (chaos: Chaos): EventFate => {
  const { config, stats } = chaos;
  if (hit(chaos, config.dropEventRate)) {
    stats.droppedEvents += 1;
    return { copies: 0, delayMs: 0, replay: false };
  }
  const duplicate = hit(chaos, config.duplicateEventRate);
  const replay = hit(chaos, config.staleEventRate);
  const delayMs = Math.round(chaos.random.next() * (config.eventDelayMs ?? 0));
  stats.duplicatedEvents += duplicate ? 1 : 0;
  stats.staleEvents += replay ? 1 : 0;
  stats.delayedEvents += delayMs > 0 ? 1 : 0;
  return { copies: duplicate ? 2 : 1, delayMs, replay };
};

export const pickEarlier = <A>(chaos: Chaos, items: readonly A[]) =>
  items.length < 2 ? undefined : chaos.random.pick(items.slice(0, -1));
