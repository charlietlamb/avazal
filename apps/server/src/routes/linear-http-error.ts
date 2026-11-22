import type { LinearError } from "@avazal/linear/linear-errors";
import { HttpApiError } from "@effect/platform";
import { Effect, Predicate } from "effect";

const isLinearError = (error: unknown): error is LinearError =>
  Predicate.isTagged(error, "LinearUnauthorized") ||
  Predicate.isTagged(error, "LinearUnavailable");

export const orLinearHttpError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.mapError(effect, (error) => {
    if (!isLinearError(error)) {
      return error as Exclude<E, LinearError>;
    }
    return error._tag === "LinearUnauthorized"
      ? new HttpApiError.Forbidden()
      : new HttpApiError.ServiceUnavailable();
  });
