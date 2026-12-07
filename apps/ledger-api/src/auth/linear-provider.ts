import {
  optionalRedacted,
  optionalString,
  providerOrigin,
} from "@avazal/config";
import { getOAuthState } from "better-auth/api";
import type { GenericOAuthConfig } from "better-auth/plugins";
import { Config, Effect, Option, Redacted, Schema } from "effect";

export const LEDGER_LINEAR_PROVIDER_ID = "linear-ledger";
export const LEDGER_LINEAR_CALLBACK_PATH = `/oauth2/callback/${LEDGER_LINEAR_PROVIDER_ID}`;
export const LEDGER_LINEAR_SETUP_PATH = "/api/ledger/linear/setup";
export const LEDGER_LINEAR_CONNECT_PATH = "/api/ledger/linear/connect";

export const ledgerLinearConfig = Config.all({
  credentials: Config.all({
    clientId: optionalString("LEDGER_LINEAR_CLIENT_ID"),
    clientSecret: optionalRedacted("LEDGER_LINEAR_CLIENT_SECRET"),
    webhookSecret: optionalRedacted("LEDGER_LINEAR_WEBHOOK_SECRET"),
  }).pipe(Config.map(Option.all)),
  siteOrigin: providerOrigin("LEDGER_SITE_ORIGIN", "https://www.avazal.com"),
  webOrigin: providerOrigin("LEDGER_LINEAR_WEB_ORIGIN", "https://linear.app"),
  apiOrigin: providerOrigin(
    "LEDGER_LINEAR_API_ORIGIN",
    "https://api.linear.app"
  ),
}).pipe(
  Config.map(({ credentials, ...origins }) =>
    Option.map(credentials, (found) => ({ ...found, ...origins }))
  ),
  Effect.orElseSucceed(() => Option.none())
);

export type LedgerLinearConfig = Option.Option.Value<
  Effect.Effect.Success<typeof ledgerLinearConfig>
>;

const Viewer = Schema.Struct({
  data: Schema.Struct({
    viewer: Schema.Struct({
      id: Schema.NonEmptyString,
      name: Schema.String,
    }),
    organization: Schema.Struct({
      id: Schema.NonEmptyString,
      name: Schema.String,
      urlKey: Schema.String,
    }),
    teams: Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({
          id: Schema.NonEmptyString,
          key: Schema.String,
          name: Schema.String,
          issueCount: Schema.Int,
        })
      ),
    }),
  }),
});

export const linearGraphql = (
  token: string,
  apiOrigin: string,
  query: string
) =>
  Effect.tryPromise(async () => {
    const response = await fetch(new URL("/graphql", apiOrigin), {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Linear responded ${response.status}`);
    }
    return await response.json();
  });

export const linearViewer = (token: string, apiOrigin: string) =>
  linearGraphql(
    token,
    apiOrigin,
    "{ viewer { id name } organization { id name urlKey } teams(first: 250) { nodes { id key name issueCount } } }"
  ).pipe(
    Effect.flatMap(Schema.decodeUnknown(Viewer)),
    Effect.map(({ data }) => data),
    Effect.withSpan("LedgerLinear.viewer")
  );

const linearUser = (token: string, apiOrigin: string) =>
  linearViewer(token, apiOrigin).pipe(
    Effect.map(({ viewer }) => ({
      id: viewer.id,
      name: viewer.name,
      email: `${viewer.id}@users.linear.invalid`,
      emailVerified: false,
    })),
    Effect.option,
    Effect.map(Option.getOrNull)
  );

export const ledgerLinearProvider = (
  config: LedgerLinearConfig
): GenericOAuthConfig => ({
  providerId: LEDGER_LINEAR_PROVIDER_ID,
  clientId: config.clientId,
  clientSecret: Redacted.value(config.clientSecret),
  authorizationUrl: new URL("/oauth/authorize", config.webOrigin).href,
  tokenUrl: new URL("/oauth/token", config.apiOrigin).href,
  scopes: ["read"],
  prompt: "consent",
  pkce: true,
  disableSignUp: true,
  getUserInfo: async ({ accessToken }) =>
    (await getOAuthState())?.link && accessToken
      ? Effect.runPromise(linearUser(accessToken, config.apiOrigin))
      : null,
});
