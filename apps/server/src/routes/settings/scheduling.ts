import { Preferences } from "@avazal/scheduling/preferences";
import { CurrentSession } from "@avazal/schema/principal";
import type {
  SchedulingPreferences,
  TimeZone,
} from "@avazal/schema/scheduling";
import { Effect, Option } from "effect";

export const getSchedulingPreferences = ({
  urlParams,
}: {
  readonly urlParams: { readonly timeZone?: TimeZone };
}) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentSession;
    return yield* (yield* Preferences).get(
      userId,
      Option.fromNullable(urlParams.timeZone)
    );
  }).pipe(Effect.withSpan("SchedulingApi.preferences"));

export const updateSchedulingPreferences = ({
  payload,
}: {
  readonly payload: SchedulingPreferences;
}) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentSession;
    return yield* (yield* Preferences).update(userId, payload);
  }).pipe(Effect.withSpan("SchedulingApi.updatePreferences"));

export const rememberTimeZone = ({
  payload,
}: {
  readonly payload: { readonly timeZone: TimeZone };
}) =>
  Effect.gen(function* () {
    const { userId } = yield* CurrentSession;
    yield* (yield* Preferences).rememberTimeZone(userId, payload.timeZone);
  }).pipe(Effect.withSpan("SchedulingApi.rememberTimeZone"));
