import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Data, Effect, Schema } from "effect";
import { AuthTest, OAuthAccess, UserInfo } from "./schemas/responses";
import { formBody, type Params } from "./wire";

export class SlackOAuthError extends Data.TaggedError("SlackOAuthError")<{
  readonly reason: string;
}> {}

const Ok = Schema.Struct({
  ok: Schema.Literal(true),
});

const post = <A, I>(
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
    const response = yield* http.execute(request);
    const body = yield* response.text;
    return yield* Schema.decodeUnknown(
      Schema.parseJson(Schema.extend(Ok, schema))
    )(body);
  }).pipe(
    Effect.mapError(
      (error) => new SlackOAuthError({ reason: `${url}: ${error._tag}` })
    )
  );

export interface CodeExchange {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly code: string;
  readonly codeVerifier?: string | undefined;
  readonly redirectUri: string;
  readonly tokenUrl: string;
}

export const exchangeCode = (exchange: CodeExchange) =>
  post(
    exchange.tokenUrl,
    {
      client_id: exchange.clientId,
      client_secret: exchange.clientSecret,
      code: exchange.code,
      redirect_uri: exchange.redirectUri,
      code_verifier: exchange.codeVerifier,
    },
    OAuthAccess
  ).pipe(Effect.withSpan("SlackOAuth.exchangeCode"));

export const connectionIdOf = (teamId: string, userId: string) =>
  `${teamId}:${userId}`;

export interface SlackIdentity {
  readonly email: string | undefined;
  readonly id: string;
  readonly image: string | undefined;
  readonly name: string;
}

export const identify = (apiUrl: string, token: string) =>
  Effect.gen(function* () {
    const who = yield* post(`${apiUrl}/auth.test`, {}, AuthTest, token);
    const { user } = yield* post(
      `${apiUrl}/users.info`,
      { user: who.user_id },
      UserInfo,
      token
    );
    const identity: SlackIdentity = {
      id: connectionIdOf(who.team_id, who.user_id),
      email: user.profile.email,
      name:
        user.profile.real_name ?? user.real_name ?? user.name ?? who.user_id,
      image: user.profile.image_192 ?? user.profile.image_72,
    };
    return identity;
  }).pipe(Effect.withSpan("SlackOAuth.identify"));
