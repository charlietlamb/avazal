import { LEDGER_SCOPES } from "@avazal/ledger/schema/oauth-scopes";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { LedgerAuth } from "../auth/ledger-auth";
import { LedgerApiConfig } from "../config";

export const makeDiscovery = Effect.gen(function* () {
  const auth = yield* LedgerAuth;
  const { resource } = yield* LedgerApiConfig;
  const { baseURL } = yield* Effect.promise(() => auth.$context);
  const metadata = yield* Effect.promise(() =>
    oauthProviderResourceClient(auth)
      .getActions()
      .getProtectedResourceMetadata({
        resource,
        authorization_servers: [baseURL],
        scopes_supported: LEDGER_SCOPES,
        bearer_methods_supported: ["header"],
        resource_name: "Avazal",
      })
  );
  return {
    authorizationServer: HttpApp.fromWebHandler(
      oauthProviderAuthServerMetadata(auth)
    ),
    protectedResource: HttpServerResponse.unsafeJson(metadata, {
      headers: { "access-control-allow-origin": "*" },
    }),
  };
});
