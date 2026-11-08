import { Preferences } from "@avazal/scheduling/preferences";
import { Availability } from "@avazal/scheduling/services/availability";
import { ConfirmMeeting } from "@avazal/scheduling/services/confirm-meeting";
import { Holds } from "@avazal/scheduling/services/holds";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option } from "effect";

const currentUser = Effect.map(CurrentMember, (member) => member.userId);

export const SchedulingApiLive = HttpApiBuilder.group(
  AvazalApi,
  "scheduling",
  (handlers) =>
    Effect.gen(function* () {
      const preferences = yield* Preferences;
      const availability = yield* Availability;
      const holds = yield* Holds;
      const meetings = yield* ConfirmMeeting;

      return handlers
        .handle("preferences", ({ urlParams }) =>
          Effect.flatMap(currentUser, (userId) =>
            preferences.get(userId, Option.fromNullable(urlParams.timeZone))
          ).pipe(Effect.withSpan("SchedulingApi.preferences"))
        )
        .handle("updatePreferences", ({ payload }) =>
          Effect.flatMap(currentUser, (userId) =>
            preferences.update(userId, payload)
          ).pipe(Effect.withSpan("SchedulingApi.updatePreferences"))
        )
        .handle("rememberTimeZone", ({ payload }) =>
          Effect.flatMap(currentUser, (userId) =>
            preferences.rememberTimeZone(userId, payload.timeZone)
          ).pipe(Effect.withSpan("SchedulingApi.rememberTimeZone"))
        )
        .handle("suggest", ({ payload }) =>
          Effect.flatMap(currentUser, (userId) =>
            availability.suggest(userId, payload)
          ).pipe(Effect.withSpan("SchedulingApi.suggest"))
        )
        .handle("hold", ({ payload }) =>
          Effect.flatMap(currentUser, (userId) =>
            holds.hold(userId, payload.draftId, payload.expiry)
          ).pipe(Effect.withSpan("SchedulingApi.hold"))
        )
        .handle("holds", ({ urlParams }) =>
          Effect.flatMap(currentUser, (userId) =>
            holds.forDraft(userId, urlParams.draftId)
          ).pipe(Effect.withSpan("SchedulingApi.holds"))
        )
        .handle("confirm", ({ payload }) =>
          Effect.flatMap(currentUser, (userId) =>
            meetings.confirm(userId, payload)
          ).pipe(Effect.withSpan("SchedulingApi.confirm"))
        );
    })
);
