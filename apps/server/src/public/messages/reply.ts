import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

export const whenOk = <A, E, R, B, E2, R2>(
  first: Effect.Effect<A | HttpServerResponse.HttpServerResponse, E, R>,
  next: (
    value: A
  ) => Effect.Effect<B | HttpServerResponse.HttpServerResponse, E2, R2>
) =>
  Effect.flatMap(first, (value) =>
    HttpServerResponse.isServerResponse(value)
      ? Effect.succeed(value)
      : next(value)
  );
