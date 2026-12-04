import { Clock, Effect, Ref, Schema } from "effect";
import {
  JEV_MAX_INPUT_TOKENS,
  SCENARIO_JEV_MODEL,
  scenarioJevCostUsd,
} from "./pricing";

const TokenCount = Schema.NonNegativeInt.pipe(
  Schema.lessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
);

const Limits = Schema.Struct({
  maxCalls: TokenCount,
  maxUsd: Schema.NonNegative.pipe(Schema.finite()),
});

const Usage = Schema.Struct({
  inputTokens: TokenCount.pipe(Schema.lessThanOrEqualTo(JEV_MAX_INPUT_TOKENS)),
  outputTokens: TokenCount,
});

const MeteredDecision = Schema.Struct({
  model: Schema.Literal(SCENARIO_JEV_MODEL),
  usage: Usage,
});

class JevMeterStopped extends Schema.TaggedError<JevMeterStopped>()(
  "JevMeterStopped",
  {
    reason: Schema.Literal(
      "invalid-limits",
      "call-limit",
      "cost-limit",
      "unmetered-attempt",
      "invalid-decision"
    ),
  }
) {}

interface ReplayRequest {
  readonly key: string;
  readonly questions: number;
}

type Attempt =
  | { readonly status: "unmetered"; readonly stage: string }
  | (typeof MeteredDecision.Type & {
      readonly status: "measured";
      readonly stage: string;
      readonly costUsd: number;
      readonly ms: number;
      readonly questions?: number;
    });

const emptyMeter = {
  attempts: [] as readonly Attempt[],
  inputTokens: 0,
  outputTokens: 0,
  replayHits: 0,
};

export const makeJevMeter = (limits: typeof Limits.Type) =>
  Effect.gen(function* () {
    const { maxCalls, maxUsd } = yield* Schema.decodeUnknown(Limits)(
      limits
    ).pipe(
      Effect.mapError(() => new JevMeterStopped({ reason: "invalid-limits" }))
    );
    const state = yield* Ref.make(emptyMeter);
    const semaphore = yield* Effect.makeSemaphore(1);
    const replay = new Map<string, unknown>();

    const remember = (
      request: ReplayRequest | undefined,
      decision: unknown
    ) => {
      if (request) {
        replay.set(request.key, decision);
      }
    };

    const measureDispatch = <A, E, R>(
      stage: string,
      dispatch: Effect.Effect<A, E, R>,
      request?: ReplayRequest
    ) =>
      Effect.uninterruptibleMask((restore) =>
        Effect.gen(function* () {
          const previous = yield* Ref.get(state);
          if (previous.attempts.at(-1)?.status === "unmetered") {
            return yield* new JevMeterStopped({ reason: "unmetered-attempt" });
          }
          if (previous.attempts.length >= maxCalls) {
            return yield* new JevMeterStopped({ reason: "call-limit" });
          }
          if (
            scenarioJevCostUsd(previous.inputTokens + JEV_MAX_INPUT_TOKENS) >
            maxUsd
          ) {
            return yield* new JevMeterStopped({ reason: "cost-limit" });
          }

          yield* Ref.set(state, {
            ...previous,
            attempts: [...previous.attempts, { status: "unmetered", stage }],
          });
          const started = yield* Clock.currentTimeMillis;
          const decision = yield* restore(dispatch);
          const { model, usage } = yield* Schema.decodeUnknown(MeteredDecision)(
            decision
          ).pipe(
            Effect.mapError(
              () => new JevMeterStopped({ reason: "invalid-decision" })
            )
          );
          const finished = yield* Clock.currentTimeMillis;
          yield* Ref.set(state, {
            ...previous,
            attempts: [
              ...previous.attempts,
              {
                status: "measured",
                stage,
                model,
                usage,
                costUsd: scenarioJevCostUsd(usage.inputTokens),
                ms: finished - started,
                ...(request ? { questions: request.questions } : {}),
              },
            ],
            inputTokens: previous.inputTokens + usage.inputTokens,
            outputTokens: previous.outputTokens + usage.outputTokens,
          });
          remember(request, decision);
          return decision;
        })
      );

    const measure = <A, E, R>(
      stage: string,
      dispatch: Effect.Effect<A, E, R>
    ) =>
      measureDispatch(stage, dispatch).pipe(
        semaphore.withPermits(1),
        Effect.withSpan("JevMeter.measure")
      );

    const measureReplay = <A, E, R>(
      stage: string,
      request: ReplayRequest,
      dispatch: Effect.Effect<A, E, R>
    ) =>
      Effect.gen(function* () {
        const cached = replay.get(request.key);
        if (cached !== undefined) {
          yield* Ref.update(state, (current) => ({
            ...current,
            replayHits: current.replayHits + 1,
          }));
          return { decision: cached as A, replayed: true };
        }
        const decision = yield* measureDispatch(stage, dispatch, request);
        return { decision, replayed: false };
      }).pipe(
        semaphore.withPermits(1),
        Effect.withSpan("JevMeter.measureReplay")
      );

    const snapshot = Ref.get(state).pipe(
      Effect.map((observed) => {
        const unmeteredCalls = Number(
          observed.attempts.at(-1)?.status === "unmetered"
        );
        return {
          ...observed,
          calls: observed.attempts.length,
          unmeteredCalls,
          costUsd: scenarioJevCostUsd(observed.inputTokens),
          reservedUsd: scenarioJevCostUsd(
            observed.inputTokens + unmeteredCalls * JEV_MAX_INPUT_TOKENS
          ),
        };
      }),
      Effect.withSpan("JevMeter.snapshot")
    );

    const clearReplay = Effect.sync(() => replay.clear()).pipe(
      semaphore.withPermits(1),
      Effect.withSpan("JevMeter.clearReplay")
    );
    return { clearReplay, measure, measureReplay, snapshot };
  });
