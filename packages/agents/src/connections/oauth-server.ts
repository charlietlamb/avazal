import type { OAuthSecret } from "@avazal/schema/agents/connections/secret";
import {
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "@effect/platform";
import {
  Clock,
  Data,
  Duration,
  Effect,
  Option,
  Redacted,
  Schema,
} from "effect";
import { harnessError } from "../harness/harness-error";

const CALL_TIMEOUT = Duration.seconds(20);
const DEFAULT_LIFETIME = Duration.hours(1);
const TRAILING_SLASH = /\/$/;

export class OAuthGrantRevoked extends Data.TaggedError("OAuthGrantRevoked")<{
  readonly status: number;
}> {}

const ResourceMetadata = Schema.Struct({
  authorization_servers: Schema.NonEmptyArray(Schema.String),
});

const ServerMetadata = Schema.Struct({
  authorization_endpoint: Schema.String,
  token_endpoint: Schema.String,
  registration_endpoint: Schema.optional(Schema.String),
  code_challenge_methods_supported: Schema.optionalWith(
    Schema.Array(Schema.String),
    { default: () => [] }
  ),
});

const Registered = Schema.Struct({ client_id: Schema.String });

const Tokens = Schema.Struct({
  access_token: Schema.String,
  refresh_token: Schema.optional(Schema.String),
  expires_in: Schema.optional(Schema.Number),
  scope: Schema.optional(Schema.String),
});
type Tokens = typeof Tokens.Type;

const TokenError = Schema.Struct({ error: Schema.String });
const isInvalidGrant = (body: unknown) =>
  Option.exists(
    Schema.decodeUnknownOption(TokenError)(body),
    ({ error }) => error === "invalid_grant"
  );

export interface AuthServer {
  readonly authorizationEndpoint: string;
  readonly registrationEndpoint: Option.Option<string>;
  readonly resource: string;
  readonly tokenEndpoint: string;
}

export interface Granted {
  readonly scopes: readonly string[];
  readonly secret: OAuthSecret;
}

const wellKnown = (url: string, document: string) => {
  const { origin, pathname } = new URL(url);
  const suffix = pathname === "/" ? "" : pathname.replace(TRAILING_SLASH, "");
  return `${origin}/.well-known/${document}${suffix}`;
};

const bodyOf = (response: HttpClientResponse.HttpClientResponse) =>
  response.json.pipe(Effect.orElseSucceed((): unknown => null));

const call = <A, I>(
  request: HttpClientRequest.HttpClientRequest,
  schema: Schema.Schema<A, I>
) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const response = yield* http
      .execute(request)
      .pipe(
        Effect.mapError(() =>
          harnessError("unavailable", "The sign-in server is unreachable")
        )
      );
    const body = yield* bodyOf(response);
    if (response.status >= 300) {
      if (isInvalidGrant(body)) {
        return yield* new OAuthGrantRevoked({ status: response.status });
      }
      return yield* harnessError(
        response.status >= 500 ? "unavailable" : "rejected",
        `The sign-in server answered ${response.status}`
      );
    }
    return yield* Schema.decodeUnknown(schema)(body).pipe(
      Effect.mapError(() =>
        harnessError("rejected", "The sign-in server sent an unexpected body")
      )
    );
  }).pipe(
    Effect.scoped,
    Effect.timeoutFail({
      duration: CALL_TIMEOUT,
      onTimeout: () =>
        harnessError("unavailable", "The sign-in server timed out"),
    })
  );

const getJson = <A, I>(url: string, schema: Schema.Schema<A, I>) =>
  call(
    HttpClientRequest.get(url).pipe(HttpClientRequest.acceptJson),
    schema
  ).pipe(Effect.catchTag("OAuthGrantRevoked", Effect.die));

export const discover = Effect.fn("OAuthServer.discover")(function* (
  resource: string
) {
  const { authorization_servers } = yield* getJson(
    wellKnown(resource, "oauth-protected-resource"),
    ResourceMetadata
  );
  const server = yield* getJson(
    wellKnown(authorization_servers[0], "oauth-authorization-server"),
    ServerMetadata
  );
  if (!server.code_challenge_methods_supported.includes("S256")) {
    return yield* harnessError(
      "rejected",
      "The sign-in server does not support PKCE"
    );
  }
  return {
    resource,
    authorizationEndpoint: server.authorization_endpoint,
    tokenEndpoint: server.token_endpoint,
    registrationEndpoint: Option.fromNullable(server.registration_endpoint),
  } satisfies AuthServer;
});

export const register = Effect.fn("OAuthServer.register")(function* (
  server: AuthServer,
  redirectUri: string,
  scopes: readonly string[]
) {
  if (Option.isNone(server.registrationEndpoint)) {
    return yield* harnessError(
      "rejected",
      "The sign-in server needs a registered client"
    );
  }
  const { client_id } = yield* call(
    HttpClientRequest.post(server.registrationEndpoint.value).pipe(
      HttpClientRequest.bodyUnsafeJson({
        client_name: "Avazal",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: scopes.join(" "),
      })
    ),
    Registered
  ).pipe(Effect.catchTag("OAuthGrantRevoked", Effect.die));
  return client_id;
});

const secretOf = (
  tokens: Tokens,
  clientId: string,
  previous: Option.Option<Redacted.Redacted<string>>
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const lifetime =
      tokens.expires_in === undefined
        ? DEFAULT_LIFETIME
        : Duration.seconds(tokens.expires_in);
    const refreshToken = Option.orElse(
      Option.map(Option.fromNullable(tokens.refresh_token), Redacted.make),
      () => previous
    );
    if (Option.isNone(refreshToken)) {
      return yield* harnessError(
        "rejected",
        "The sign-in server did not grant offline access"
      );
    }
    return {
      secret: {
        _tag: "OAuth",
        accessToken: Redacted.make(tokens.access_token),
        refreshToken: refreshToken.value,
        expiresAt: new Date(now + Duration.toMillis(lifetime)),
        clientId,
      },
      scopes: tokens.scope?.split(" ").filter(Boolean) ?? [],
    } satisfies Granted;
  });

const tokenRequest = (
  server: AuthServer,
  params: Readonly<Record<string, string>>
) =>
  call(
    HttpClientRequest.post(server.tokenEndpoint).pipe(
      HttpClientRequest.acceptJson,
      HttpClientRequest.bodyUrlParams({ ...params, resource: server.resource })
    ),
    Tokens
  );

export const exchangeCode = (
  server: AuthServer,
  input: {
    readonly clientId: string;
    readonly code: Redacted.Redacted<string>;
    readonly redirectUri: string;
    readonly verifier: Redacted.Redacted<string>;
  }
) =>
  tokenRequest(server, {
    grant_type: "authorization_code",
    code: Redacted.value(input.code),
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    code_verifier: Redacted.value(input.verifier),
  }).pipe(
    Effect.flatMap((tokens) => secretOf(tokens, input.clientId, Option.none())),
    Effect.withSpan("OAuthServer.exchangeCode")
  );

export const refreshGrant = (server: AuthServer, secret: OAuthSecret) =>
  tokenRequest(server, {
    grant_type: "refresh_token",
    refresh_token: Redacted.value(secret.refreshToken),
    client_id: secret.clientId,
  }).pipe(
    Effect.flatMap((tokens) =>
      secretOf(tokens, secret.clientId, Option.some(secret.refreshToken))
    ),
    Effect.map(({ secret: next }) => next),
    Effect.withSpan("OAuthServer.refresh")
  );
