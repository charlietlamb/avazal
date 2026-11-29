import { ServerUnreachable } from "@avazal/schema/errors";
import { HttpApiError } from "@effect/platform";
import { Cause, Effect, Option } from "effect";

export const notFound = () => Effect.fail(new HttpApiError.NotFound());

export const forbidden = () => Effect.fail(new HttpApiError.Forbidden());

export const badRequest = () => Effect.fail(new HttpApiError.BadRequest());

export const conflict = () => Effect.fail(new HttpApiError.Conflict());

export const found = <A, E, R>(lookup: Effect.Effect<Option.Option<A>, E, R>) =>
  Effect.flatMap(
    lookup,
    Option.match({ onNone: notFound, onSome: Effect.succeed })
  );

export const unreachable =
  (message: string) =>
  <E extends { readonly _tag: string }>(error: E) =>
    Effect.logWarning("dependency unreachable", Cause.fail(error)).pipe(
      Effect.annotateLogs({ tag: error._tag }),
      Effect.zipRight(Effect.fail(new ServerUnreachable({ message })))
    );

export const dependencyUnreachable = unreachable(
  "A service Avazal relies on is not responding"
);
