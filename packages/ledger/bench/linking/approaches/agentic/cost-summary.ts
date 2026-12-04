import { Clock, Effect } from "effect";
import type { LinkJudgeShape } from "../../../../src/links/judge";

interface Meter {
  cached: number;
  calls: number;
  costUsd: number;
  providerMs: number;
}

export const measure = <A, E>(
  judge: LinkJudgeShape["decide"],
  run: (judge: LinkJudgeShape["decide"]) => Effect.Effect<A, E>
) =>
  Effect.gen(function* () {
    const start = yield* Clock.currentTimeMillis;
    const meter: Meter = { calls: 0, cached: 0, costUsd: 0, providerMs: 0 };
    const observed: LinkJudgeShape["decide"] = (state, questions) =>
      Effect.gen(function* () {
        meter.calls += 1;
        const result = yield* judge(state, questions);
        if (result.cached) {
          meter.cached += 1;
        } else {
          meter.providerMs += result.ms;
          meter.costUsd += result.costUsd;
        }
        return result;
      });
    const result = yield* run(observed);
    const end = yield* Clock.currentTimeMillis;
    return { result, meter, wallMs: end - start };
  });

interface Timing {
  readonly extraCalls: number;
  readonly extraProviderMs: number;
  readonly extraUsd: number;
  readonly extraWallMs: number;
  readonly routed: boolean;
}

const p95 = (values: readonly number[]) =>
  values.toSorted((left, right) => left - right)[
    Math.ceil(values.length * 0.95) - 1
  ] ?? null;

export const costSummary = (rows: readonly Timing[]) => {
  const escalated = rows.filter(({ routed }) => routed);
  const sum = (field: "extraCalls" | "extraUsd" | "extraWallMs") =>
    rows.reduce((total, row) => total + row[field], 0);
  const count = rows.length;
  return {
    count,
    escalated: escalated.length,
    extraCalls: sum("extraCalls"),
    extraUsd: sum("extraUsd"),
    extraUsdPerEscalation: escalated.length
      ? escalated.reduce((total, row) => total + row.extraUsd, 0) /
        escalated.length
      : null,
    extraWallP95MsPerEscalation: p95(
      escalated.map(({ extraWallMs }) => extraWallMs)
    ),
    extraProviderP95MsPerEscalation: p95(
      escalated.map(({ extraProviderMs }) => extraProviderMs)
    ),
    extraUsdPer1kEvents: count ? (sum("extraUsd") * 1000) / count : null,
    extraSerialMsPer1kEvents: count
      ? (sum("extraWallMs") * 1000) / count
      : null,
    extraWallP95MsAcrossEvents: p95(rows.map(({ extraWallMs }) => extraWallMs)),
  };
};
