import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Data, Effect, Option, Schema } from "effect";
import { AuthTest } from "../schemas/auth-test";
import { Envelope, OAuthAccess, UserInfo } from "../schemas/responses";
import { formBody, type Params, REQUEST_TIMEOUT } from "../transport/wire";

export class SlackOAuthError extends Data.TaggedError("SlackOAuthError")<{
  readonly reason: string;
}> {
  override get message() {
    return this.reason;
  }
}

const decodeEnvelope = Schema.decodeUnknownOption(Schema.parseJson(Envelope));

const statusFailure = (url: string, status: number) => {
  if (status === 429) {
    return Option.some(new SlackOAuthError({ reason: `${url}: ratelimited` }));
  }
  return status >= 500
    ? Option.some(new SlackOAuthError({ reason: `${url}: http ${status}` }))
    : Option.none();
};

export const postOAuthResponse = <A, I>(
  url: string,
  params: Params,
  schema: Schema.Schema<A, I>,
  token?: string
) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const base = HttpClientRequest.post(url).pipe(
      HttpClientRequest.bodyText(
        formBody(params),
        "application/x-www-form-urlencoded"
      )
    );
    const request =
      token === undefined ? base : HttpClientRequest.bearerToken(base, token);
    const response = yield* http.execute(request).pipe(
      Effect.timeoutFail({
        duration: REQUEST_TIMEOUT,
        onTimeout: () => new SlackOAuthError({ reason: `${url}: timed out` }),
      })
    );
    const failedStatus = statusFailure(url, response.status);
    if (Option.isSome(failedStatus)) {
      return yield* failedStatus.value;
    }
    const body = yield* response.text;
    const envelope = decodeEnvelope(body);
    if (Option.isNone(envelope)) {
      return yield* new SlackOAuthError({ reason: `${url}: ParseError` });
    }
    if (!envelope.value.ok) {
      return yield* new SlackOAuthError({
        reason: `${url}: ${envelope.value.error ?? "unknown_error"}`,
      });
    }
    const result = yield* Schema.decodeUnknown(Schema.parseJson(schema))(body);
    return { result, headers: response.headers };
  }).pipe(
    Effect.mapError((error) =>
      error._tag === "SlackOAuthError"
        ? error
        : new SlackOAuthError({ reason: `${url}: ${error._tag}` })
    )
  );

export const postOAuth = <A, I>(
  url: string,
  params: Params,
  schema: Schema.Schema<A, I>,
  token?: string
) =>
  Effect.map(
    postOAuthResponse(url, params, schema, token),
    ({ result }) => result
  );

export interface CodeExchange {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly code: string;
  readonly codeVerifier?: string | undefined;
  readonly redirectUri: string;
  readonly tokenUrl: string;
}

export const exchange = <A, I>(
  exchange: CodeExchange,
  schema: Schema.Schema<A, I>
) =>
  postOAuth(
    exchange.tokenUrl,
    {
      client_id: exchange.clientId,
      client_secret: exchange.clientSecret,
      code: exchange.code,
      redirect_uri: exchange.redirectUri,
      code_verifier: exchange.codeVerifier,
    },
    schema
  ).pipe(Effect.withSpan("SlackOAuth.exchangeCode"));
export const exchangeCode = (input: CodeExchange) =>
  exchange(input, OAuthAccess);

export const connectionIdOf = (teamId: string, userId: string) =>
  `${teamId}:${userId}`;

export interface SlackIdentity {
  readonly email: string | undefined;
  readonly guest: boolean;
  readonly id: string;
  readonly image: string | undefined;
  readonly name: string;
}

const Revoked = Schema.Struct({ revoked: Schema.optional(Schema.Boolean) });

export const revokeToken = (apiUrl: string, token: string) =>
  postOAuth(`${apiUrl}/auth.revoke`, {}, Revoked, token).pipe(
    Effect.asVoid,
    Effect.withSpan("SlackOAuth.revokeToken")
  );

export const identify = (apiUrl: string, token: string) =>
  Effect.gen(function* () {
    const who = yield* postOAuth(`${apiUrl}/auth.test`, {}, AuthTest, token);
    const { user } = yield* postOAuth(
      `${apiUrl}/users.info`,
      { user: who.user_id },
      UserInfo,
      token
    );
    const identity: SlackIdentity = {
      id: connectionIdOf(who.team_id, who.user_id),
      email: user.profile.email,
      guest: user.is_restricted === true || user.is_ultra_restricted === true,
      name:
        user.profile.real_name ?? user.real_name ?? user.name ?? who.user_id,
      image: user.profile.image_192 ?? user.profile.image_72,
    };
    return identity;
  }).pipe(Effect.withSpan("SlackOAuth.identify"));
