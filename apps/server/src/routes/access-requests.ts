import { AutumnConfigLive } from "@avazal/billing/services/autumn-config";
import {
  PendingAuthentication,
  PendingUser,
} from "@avazal/schema/access/requests";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { AccessApprovalsLive } from "../billing/access-approvals";
import { AccessRequests, AccessRequestsLive } from "../billing/access-requests";
import { makeSignedIn } from "./authentication";

export const PendingAuthenticationLive = Layer.effect(
  PendingAuthentication,
  Effect.map(makeSignedIn, (signedIn) =>
    Effect.map(signedIn, ({ session, userId }) => ({
      userId,
      email: session.user.email,
    }))
  )
);

export const AccessRequestsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "accessRequests",
  (handlers) =>
    Effect.map(AccessRequests, (requests) =>
      handlers
        .handle("create", ({ payload }) =>
          Effect.flatMap(PendingUser, (requester) =>
            requests.submit(requester, payload)
          )
        )
        .handle("mine", () => Effect.flatMap(PendingUser, requests.mine))
    )
).pipe(
  Layer.provide(AccessRequestsLive),
  Layer.provide(AccessApprovalsLive),
  Layer.provide(AutumnConfigLive)
);
