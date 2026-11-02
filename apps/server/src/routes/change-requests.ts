import type { StartChangeRequest } from "@avazal/schema/change-requests";
import { RateLimited } from "@avazal/schema/errors";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect, Layer } from "effect";
import {
  ChangeRequests,
  ChangeRequestsLive,
} from "../change-requests/change-requests";
import { ChangeRequestsConfigLive } from "../change-requests/change-requests-config";
import { RoutineClientLive } from "../change-requests/routine-client";

export const ChangeRequestsServiceLive = ChangeRequestsLive.pipe(
  Layer.provide(RoutineClientLive),
  Layer.provide(ChangeRequestsConfigLive),
  Layer.orDie
);

export const changeRequestAccess = () =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    return { available: yield* (yield* ChangeRequests).available(member) };
  }).pipe(Effect.withSpan("ChangeRequestsApi.access"));

export const startChangeRequest = ({
  payload,
}: {
  readonly payload: StartChangeRequest;
}) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    return yield* (yield* ChangeRequests).start(member, payload.prompt);
  }).pipe(
    Effect.catchTags({
      ChangeRequestsNotAllowed: () => new HttpApiError.NotFound(),
      RoutineBusy: ({ retryAfterSeconds }) =>
        new RateLimited({
          message: "Too many change requests right now",
          retryAfterSeconds,
        }),
      RoutineUnavailable: () => new HttpApiError.ServiceUnavailable(),
    }),
    Effect.withSpan("ChangeRequestsApi.start")
  );
