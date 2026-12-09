import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { isStaff } from "@avazal/schema/staff/metrics";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Clock, Effect } from "effect";
import { makeStaffUsage } from "../staff/metrics";
import { makeSignedIn } from "./authentication";

export const StaffApiLive = HttpApiBuilder.group(
  AvazalApi,
  "staff",
  (handlers) =>
    Effect.gen(function* () {
      const signedIn = yield* makeSignedIn;
      const usage = yield* makeStaffUsage;
      return handlers.handle("usage", () =>
        Effect.gen(function* () {
          const { session } = yield* signedIn;
          if (!isStaff(session.user)) {
            return yield* new HttpApiError.Forbidden();
          }
          return yield* usage(new Date(yield* Clock.currentTimeMillis)).pipe(
            Effect.orDie
          );
        }).pipe(Effect.withSpan("StaffApi.usage"))
      );
    })
);
