import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";

export const found = <A, E, R>(lookup: Effect.Effect<Option.Option<A>, E, R>) =>
  Effect.flatMap(
    lookup,
    Option.match({
      onNone: () => Effect.fail(new HttpApiError.NotFound()),
      onSome: Effect.succeed,
    })
  );
