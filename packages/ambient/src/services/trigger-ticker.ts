import { Context, Effect, Layer } from "effect";

export class TriggerTicker extends Context.Tag("@avazal/ambient/TriggerTicker")<
  TriggerTicker,
  { readonly tick: Effect.Effect<number> }
>() {}

export const TriggerTickerNoop = Layer.succeed(
  TriggerTicker,
  TriggerTicker.of({
    tick: Effect.succeed(0).pipe(Effect.withSpan("TriggerTicker.tick")),
  })
);
