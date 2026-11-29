import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { RateLimited } from "@avazal/schema/errors";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Duration, Effect, Layer, Option } from "effect";
import {
  ChangeRequests,
  ChangeRequestsLive,
} from "../change-requests/change-requests";
import { ChangeRequestsConfigLive } from "../change-requests/change-requests-config";

const DEFAULT_RETRY_AFTER = Duration.minutes(1);

export const ChangeRequestsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "changeRequests",
  (handlers) =>
    Effect.gen(function* () {
      const changeRequests = yield* ChangeRequests;

      return handlers
        .handle("access", () =>
          Effect.flatMap(CurrentMember, changeRequests.available).pipe(
            Effect.map((available) => ({ available })),
            Effect.withSpan("ChangeRequestsApi.access")
          )
        )
        .handle("start", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            changeRequests.start(member, payload.prompt)
          ).pipe(
            Effect.catchTags({
              ChangeRequestsNotAllowed: () => new HttpApiError.NotFound(),
              HarnessError: ({ reason, retryAfter }) =>
                reason === "rate_limited"
                  ? new RateLimited({
                      message: "Too many change requests right now",
                      retryAfterSeconds: Duration.toSeconds(
                        Option.getOrElse(retryAfter, () => DEFAULT_RETRY_AFTER)
                      ),
                    })
                  : new HttpApiError.ServiceUnavailable(),
            }),
            Effect.withSpan("ChangeRequestsApi.start")
          )
        );
    })
).pipe(
  Layer.provide(
    ChangeRequestsLive.pipe(
      Layer.provide(ChangeRequestsConfigLive),
      Layer.orDie
    )
  )
);
