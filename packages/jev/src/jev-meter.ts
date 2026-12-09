import { Context, Effect, Exit, Record, Schema } from "effect";
import { type JevShape, jevCostUsd } from "./jev";
import { recordJevCall } from "./jev-observe";
import type { Questions } from "./question";

const CHARS_PER_TOKEN = 3;

export class SafeguardReached extends Schema.TaggedError<SafeguardReached>()(
  "SafeguardReached",
  { meter: Schema.String }
) {}

export class MeterUnavailable extends Schema.TaggedError<MeterUnavailable>()(
  "MeterUnavailable",
  {}
) {}

export interface Account {
  readonly account: string;
  readonly meter: string;
}

export interface Charge extends Account {
  readonly usd: number;
}

export interface Reservation extends Charge {
  readonly at: number;
}

export interface JevMeterShape {
  readonly reserve: (
    charge: Charge
  ) => Effect.Effect<Reservation, SafeguardReached | MeterUnavailable>;
  readonly settle: (
    reservation: Reservation,
    spentUsd: number
  ) => Effect.Effect<void, MeterUnavailable>;
}

export class JevMeter extends Context.Tag("@avazal/jev/JevMeter")<
  JevMeter,
  JevMeterShape
>() {}

export const worstCaseUsd = (questions: Questions, input: unknown) =>
  jevCostUsd({
    input_tokens: Math.ceil(
      JSON.stringify({
        input,
        questions: Record.map(questions, (question) => question.wire),
      }).length / CHARS_PER_TOKEN
    ),
    output_tokens: 0,
  });

export const metered = <A, E, R>(
  meter: JevMeterShape,
  charge: Charge,
  use: Effect.Effect<A, E, R>,
  spentUsd: (value: A) => number
) =>
  Effect.acquireUseRelease(
    meter.reserve(charge),
    () => use,
    (reservation, exit) =>
      meter
        .settle(
          reservation,
          Exit.match(exit, { onFailure: () => 0, onSuccess: spentUsd })
        )
        .pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("meter settle failed", error)
          )
        )
  );

export const meteredAsk =
  (jev: JevShape, meter: JevMeterShape) =>
  <Q extends Questions>(account: Account, questions: Q, input: unknown) =>
    metered(
      meter,
      { ...account, usd: worstCaseUsd(questions, input) },
      jev.ask(questions, input),
      ({ usage }) => jevCostUsd(usage)
    ).pipe(
      Effect.tapErrorTag("SafeguardReached", () =>
        recordJevCall("safeguard", 0)
      ),
      Effect.annotateLogs({ meter: account.meter, orgId: account.account }),
      Effect.withSpan("JevMeter.ask")
    );
