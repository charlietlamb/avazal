import type { LinearError } from "@avazal/linear/linear-errors";
import { HttpApiError } from "@effect/platform";
import { Effect, Predicate } from "effect";

const HTTP_ERRORS = {
  LinearUnauthorized: () => new HttpApiError.Forbidden(),
  LinearUnavailable: () => new HttpApiError.ServiceUnavailable(),
  LinearInvalid: () => new HttpApiError.BadRequest(),
} satisfies Record<LinearError["_tag"], () => unknown>;

const isLinearError = (error: unknown): error is LinearError =>
  Predicate.hasProperty(error, "_tag") &&
  typeof error._tag === "string" &&
  error._tag in HTTP_ERRORS;

export const orLinearHttpError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.mapError(effect, (error) =>
    isLinearError(error)
      ? HTTP_ERRORS[error._tag]()
      : (error as Exclude<E, LinearError>)
  );
