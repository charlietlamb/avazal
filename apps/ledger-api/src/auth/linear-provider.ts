import {
  ledgerSiteOrigin,
  optionalRedacted,
  optionalString,
  providerOrigin,
} from "@avazal/config";
import { getOAuthState } from "better-auth/api";
import type { GenericOAuthConfig } from "better-auth/plugins";
import {
  Config,
  ConfigError,
  Data,
  Effect,
  Either,
  Option,
  Record,
  Redacted,
  Schema,
} from "effect";

export const LEDGER_LINEAR_PROVIDER_ID = "linear-ledger";
export const LEDGER_LINEAR_CALLBACK_PATH = `/oauth2/callback/${LEDGER_LINEAR_PROVIDER_ID}`;
export const LEDGER_LINEAR_SETUP_PATH = "/api/ledger/linear/setup";
export const LEDGER_LINEAR_CONNECT_PATH = "/api/ledger/linear/connect";

const LINEAR_KEYS = {
  clientId: "LEDGER_LINEAR_CLIENT_ID",
  clientSecret: "LEDGER_LINEAR_CLIENT_SECRET",
  webhookSecret: "LEDGER_LINEAR_WEBHOOK_SECRET",
} as const;

const linearCredentials = Config.all({
  clientId: optionalString(LINEAR_KEYS.clientId),
  clientSecret: optionalRedacted(LINEAR_KEYS.clientSecret),
  webhookSecret: optionalRedacted(LINEAR_KEYS.webhookSecret),
}).pipe(
  Config.mapOrFail((found) => {
    const missing = Object.values(
      Record.filterMap(found, (value: Option.Option<unknown>, key) =>
        Option.isNone(value) ? Option.some(LINEAR_KEYS[key]) : Option.none()
      )
    );
    return missing.length > 0 && missing.length < Record.size(LINEAR_KEYS)
      ? Either.left(
          ConfigError.MissingData([], `Missing ${missing.join(", ")}`)
        )
      : Either.right(Option.all(found));
  })
);

export const ledgerLinearConfig = Config.all({
  credentials: linearCredentials,
  siteOrigin: ledgerSiteOrigin,
  webOrigin: providerOrigin("LEDGER_LINEAR_WEB_ORIGIN", "https://linear.app"),
  apiOrigin: providerOrigin(
    "LEDGER_LINEAR_API_ORIGIN",
    "https://api.linear.app"
  ),
}).pipe(
  Config.map(({ credentials, ...origins }) =>
    Option.map(credentials, (found) => ({ ...found, ...origins }))
  ),
  Effect.tapError((error) =>
    Effect.logError("Ledger Linear is off: its config is incomplete").pipe(
      Effect.annotateLogs({ error: String(error) })
    )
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

class LinearResponseError extends Data.TaggedError("LinearResponseError")<{
  readonly message: string;
  readonly status: number;
}> {}

export const linearGraphql = (
  token: string,
  apiOrigin: string,
  query: string
) =>
  Effect.gen(function* () {
    const response = yield* Effect.tryPromise(() =>
      fetch(new URL("/graphql", apiOrigin), {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(10_000),
      })
    );
    if (!response.ok) {
      return yield* new LinearResponseError({
        message: `Linear responded ${response.status}`,
        status: response.status,
      });
    }
    return yield* Effect.tryPromise<unknown>(() => response.json());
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
