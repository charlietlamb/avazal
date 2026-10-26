import { symmetricDecrypt } from "better-auth/crypto";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { Auth, type AuthInstance } from "./auth";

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
  readonly refreshToken: TokenRequest;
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

const traced =
  (name: string, request: TokenRequest): TokenRequest =>
  (ref) =>
    request(ref).pipe(
      Effect.withSpan(`Connections.${name}`),
      Effect.annotateLogs({
        userId: ref.userId,
        providerId: ref.providerId,
        accountId: ref.accountId,
      })
    );

const fromAuthApi =
  (run: (ref: ConnectionRef) => Promise<{ accessToken?: string }>) =>
  (ref: ConnectionRef) =>
    Effect.tryPromise({ try: () => run(ref), catch: failureOf }).pipe(
      Effect.flatMap((tokens) =>
        tokens.accessToken
          ? Effect.succeed(Redacted.make(tokens.accessToken))
          : Effect.fail(new TokenUnavailable({ reason: "no access token" }))
      )
    );

const readRefreshToken = async (
  auth: Pick<AuthInstance, "$context">,
  ref: ConnectionRef
) => {
  const context = await auth.$context;
  const stored = await context.internalAdapter.findAccountByProviderId(
    ref.accountId,
    ref.providerId
  );
  if (stored === null || stored.userId !== ref.userId) {
    return new ConnectionNotFound();
  }
  return stored.refreshToken
    ? Redacted.make(
        await symmetricDecrypt({
          key: context.secretConfig,
          data: stored.refreshToken,
        })
      )
    : new TokenUnavailable({ reason: "no refresh token" });
};

const fromStoredRefreshToken =
  (auth: Pick<AuthInstance, "$context">): TokenRequest =>
  (ref) =>
    Effect.tryPromise({
      try: () => readRefreshToken(auth, ref),
      catch: () => new TokenUnavailable({ reason: "refresh token unreadable" }),
    }).pipe(
      Effect.flatMap((found) =>
        Redacted.isRedacted(found) ? Effect.succeed(found) : Effect.fail(found)
      )
    );

export const ConnectionsLive = Layer.effect(
  Connections,
  Effect.map(Auth, (auth) =>
    Connections.of({
      accessToken: traced(
        "accessToken",
        fromAuthApi((ref) => auth.api.getAccessToken({ body: ref }))
      ),
      refreshAccessToken: traced(
        "refreshAccessToken",
        fromAuthApi((ref) => auth.api.refreshToken({ body: ref }))
      ),
      refreshToken: traced("refreshToken", fromStoredRefreshToken(auth)),
    })
  )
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
      Connections.of({
        accessToken: lookup,
        refreshAccessToken: refresh,
        refreshToken: lookup,
      })
    ),
  };
};
