import { Cause, Clock, Duration, Effect, Exit, HashMap, Option } from "effect";
import { type JevDecision, type JevError, jevCostUsd } from "./jev";
import { updateJevHealth } from "./jev-health";
import { emitMetrics } from "./metrics";
import type { Questions } from "./question";

const HTTP_STATUS = /^\d+$/;
const JEV_PREFIX = /^jev /;

const outcomeOf = (error: JevError) => {
  const reason = error.reason.replace(JEV_PREFIX, "");
  return HTTP_STATUS.test(reason)
    ? `http_${reason}`
    : reason.replaceAll(" ", "_");
};

export interface Answered<Q extends Questions> {
  readonly decision: JevDecision<Q>;
  readonly typesafe: Record<string, string>;
}

const meterNow = Effect.map(
  Effect.logAnnotations,
  (annotations) =>
    Option.getOrElse(
      Option.filter(
        HashMap.get(annotations, "meter"),
        (meter) => typeof meter === "string"
      ),
      () => "unmetered"
    ) as string
);

export const recordJevCall = (
  outcome: string,
  ms: number,
  facts: Record<string, string | number> = {}
) =>
  Effect.gen(function* () {
    const meter = yield* meterNow;
    const ok = outcome === "ok";
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    yield* Effect.annotateCurrentSpan({ meter, outcome, ms, ...facts });
    yield* (ok ? Effect.logInfo : Effect.logWarning)("jev call").pipe(
      Effect.annotateLogs({ outcome, ms, ...facts })
    );
    yield* emitMetrics(
      "Avazal/Jev",
      { Meter: meter, Outcome: outcome },
      {
        Calls: 1,
        Errors: ok ? 0 : 1,
        LatencyMs: ms,
        InputTokens: Number(facts.input_tokens ?? 0),
        OutputTokens: Number(facts.output_tokens ?? 0),
        SpendUsd: Number(facts.costUsd ?? 0),
      }
    );
    yield* updateJevHealth((status) => ({
      ...status,
      ...(ok
        ? { lastOk: { at, meter, outcome } }
        : { lastError: { at, meter, outcome } }),
    }));
  });

const factsOf = <Q extends Questions>({ decision, typesafe }: Answered<Q>) => ({
  model: decision.model,
  ...decision.usage,
  costUsd: jevCostUsd(decision.usage),
  ...typesafe,
});

export const observeJevCall = <Q extends Questions>(
  call: Effect.Effect<Answered<Q>, JevError>
) =>
  Effect.gen(function* () {
    const [elapsed, exit] = yield* Effect.timed(Effect.exit(call));
    const ms = Math.round(Duration.toMillis(elapsed));
    yield* Exit.match(exit, {
      onSuccess: (answered) => recordJevCall("ok", ms, factsOf(answered)),
      onFailure: (cause) =>
        recordJevCall(
          Option.match(Cause.failureOption(cause), {
            onNone: () => "defect",
            onSome: outcomeOf,
          }),
          ms
        ),
    });
    return yield* Effect.map(exit, ({ decision }) => decision);
  });
