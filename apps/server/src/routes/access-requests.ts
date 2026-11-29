import { PendingAuthentication } from "@avazal/schema/access/requests";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Layer } from "effect";

export const PendingAuthenticationLive = Layer.succeed(
  PendingAuthentication,
  Effect.fail(new HttpApiError.Unauthorized())
);

export const AccessRequestsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "accessRequests",
  (handlers) =>
    handlers
      .handle("create", () =>
        Effect.dieMessage("Access requests are not built yet").pipe(
          Effect.withSpan("AccessRequestsApi.create")
        )
      )
      .handle("mine", () =>
        Effect.succeed(null).pipe(Effect.withSpan("AccessRequestsApi.mine"))
      )
);
