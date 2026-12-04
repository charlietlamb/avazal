import { AuthConfig } from "@avazal/auth/config";
import { Database } from "@avazal/db/client";
import { LinearProvider } from "@avazal/linear/linear-provider";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";
import { connectionActor, noStoreRedirect, now } from "./connection-actor";
import { linearConnectStore } from "./linear-connect-store";
import { orLinearHttpError } from "./linear-http-error";

const CONNECT_INTENT_TTL = 10 * 60 * 1000;

export const LinearConnectionApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linearConnection",
  (handlers) =>
    Effect.gen(function* () {
      const store = linearConnectStore(yield* Database);
      const provider = yield* LinearProvider;
      const connections = yield* LinearConnections;
      const { url } = yield* AuthConfig;
      const redirectUri = new URL("/v1/linear/connection/callback", url).href;
      const settings = new URL(WORKSPACE_PATHS.organization, url).href;

      return handlers
        .handle("status", () =>
          Effect.gen(function* () {
            const { organizationId } = yield* CurrentMember;
            const workspace = yield* connections.workspace(organizationId);
            return {
              configured: provider.configured,
              workspace: Option.getOrNull(
                Option.map(workspace, ({ name, urlKey }) => ({ name, urlKey }))
              ),
            };
          }).pipe(Effect.withSpan("LinearConnection.status"))
        )
        .handle("connect", () =>
          Effect.gen(function* () {
            const actor = yield* connectionActor;
            if (!provider.configured) {
              return yield* new HttpApiError.ServiceUnavailable();
            }
            const expiresAt = new Date(
              (yield* now).getTime() + CONNECT_INTENT_TTL
            );
            const state = yield* store.begin(actor, expiresAt);
            const next = Option.flatMap(Option.fromNullable(state), (id) =>
              provider.authorizeUrl(id, redirectUri)
            );
            return Option.isSome(next)
              ? { next: next.value }
              : yield* new HttpApiError.ServiceUnavailable();
          }).pipe(Effect.withSpan("LinearConnection.connect"))
        )
        .handle("callback", ({ urlParams: { state, code } }) =>
          Effect.gen(function* () {
            const actor = yield* connectionActor;
            if (!(yield* store.consume(actor, state, yield* now))) {
              return yield* new HttpApiError.Forbidden();
            }
            if (code !== undefined) {
              yield* connections.connect({ ...actor, code, redirectUri }).pipe(
                orLinearHttpError,
                Effect.catchTag("LinearAlreadyConnected", () =>
                  Effect.fail(new HttpApiError.Conflict())
                )
              );
            }
            return noStoreRedirect(settings);
          }).pipe(Effect.withSpan("LinearConnection.callback"))
        )
        .handle("disconnect", () =>
          Effect.flatMap(connectionActor, ({ organizationId }) =>
            connections.disconnect(organizationId)
          ).pipe(Effect.withSpan("LinearConnection.disconnect"))
        );
    })
);
