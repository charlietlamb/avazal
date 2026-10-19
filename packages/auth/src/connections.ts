import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { Auth } from "./auth";

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  "ConnectionNotFound",
  {}
) {}

export class TokenUnavailable extends Schema.TaggedError<TokenUnavailable>()(
  "TokenUnavailable",
  { reason: Schema.String }
) {}

export interface ConnectionRef {
  readonly accountId: string;
  readonly providerId: string;
  readonly userId: string;
}

type TokenRequest = (
  ref: ConnectionRef
) => Effect.Effect<
  Redacted.Redacted<string>,
  ConnectionNotFound | TokenUnavailable
>;

export interface ConnectionsShape {
  readonly accessToken: TokenRequest;
  readonly refreshAccessToken: TokenRequest;
}

export class Connections extends Context.Tag("@avazal/auth/Connections")<
  Connections,
  ConnectionsShape
>() {}

const failureOf = (error: unknown) => {
  const code =
    typeof error === "object" && error !== null && "body" in error
      ? (error as { body?: { code?: string } }).body?.code
      : undefined;
  return code === "ACCOUNT_NOT_FOUND"
    ? new ConnectionNotFound()
    : new TokenUnavailable({ reason: code ?? "token request failed" });
};

export const ConnectionsLive = Layer.effect(
  Connections,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const request =
      (
        name: string,
        run: (ref: ConnectionRef) => Promise<{ accessToken?: string }>
      ): TokenRequest =>
      (ref) =>
        Effect.tryPromise({ try: () => run(ref), catch: failureOf }).pipe(
          Effect.flatMap((tokens) =>
            tokens.accessToken
              ? Effect.succeed(Redacted.make(tokens.accessToken))
              : Effect.fail(new TokenUnavailable({ reason: "no access token" }))
          ),
          Effect.withSpan(`Connections.${name}`),
          Effect.annotateLogs({
            userId: ref.userId,
            providerId: ref.providerId,
            accountId: ref.accountId,
          })
        );
    return Connections.of({
      accessToken: request("accessToken", (ref) =>
        auth.api.getAccessToken({ body: ref })
      ),
      refreshAccessToken: request("refreshAccessToken", (ref) =>
        auth.api.refreshToken({ body: ref })
      ),
    });
  })
);

export interface ConnectionsMemoryControl {
  readonly fail: (accountId: string) => void;
  readonly forget: (accountId: string) => void;
  readonly grant: (accountId: string, token: string) => void;
  readonly revoke: (accountId: string) => void;
}

const refreshRefused = () =>
  Effect.fail(new TokenUnavailable({ reason: "FAILED_TO_GET_ACCESS_TOKEN" }));

export const makeConnectionsMemory = () => {
  const tokens = new Map<string, string | null>();
  const revoked = new Set<string>();
  const lookup: TokenRequest = (ref) =>
    Effect.suspend((): ReturnType<TokenRequest> => {
      const token = tokens.get(ref.accountId);
      if (token === undefined) {
        return Effect.fail(new ConnectionNotFound());
      }
      return token === null
        ? refreshRefused()
        : Effect.succeed(Redacted.make(token));
    });
  const refresh: TokenRequest = (ref) =>
    Effect.suspend(() =>
      revoked.has(ref.accountId) ? refreshRefused() : lookup(ref)
    );
  const control: ConnectionsMemoryControl = {
    grant: (accountId, token) => {
      revoked.delete(accountId);
      tokens.set(accountId, token);
    },
    fail: (accountId) => tokens.set(accountId, null),
    forget: (accountId) => tokens.delete(accountId),
    revoke: (accountId) => revoked.add(accountId),
  };
  return {
    control,
    layer: Layer.succeed(
      Connections,
      Connections.of({ accessToken: lookup, refreshAccessToken: refresh })
    ),
  };
};
