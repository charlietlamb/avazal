import { symmetricDecrypt } from "better-auth/crypto";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { Auth, type AuthInstance } from "../auth";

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
  (auth: Pick<AuthInstance, "$context">) =>
  (run: (ref: ConnectionRef) => Promise<{ accessToken?: string }>) =>
  (ref: ConnectionRef) =>
    ownedAccount(auth, ref).pipe(
      Effect.flatMap(({ stored }) =>
        Effect.tryPromise({
          try: () => run({ ...ref, accountId: stored.id }),
          catch: failureOf,
        })
      ),
      Effect.flatMap((tokens) =>
        tokens.accessToken
          ? Effect.succeed(Redacted.make(tokens.accessToken))
          : Effect.fail(new TokenUnavailable({ reason: "no access token" }))
      )
    );

const errorName = (cause: unknown) =>
  cause instanceof Error ? cause.name : typeof cause;

const unreadable =
  (step: string) =>
  <A>(work: () => Promise<A>) =>
    Effect.tryPromise({ try: work, catch: (cause) => cause }).pipe(
      Effect.catchAll((cause) =>
        Effect.logWarning("refresh token unreadable").pipe(
          Effect.annotateLogs({ step, error: errorName(cause) }),
          Effect.zipRight(
            new TokenUnavailable({ reason: "refresh token unreadable" })
          )
        )
      )
    );

const ownedAccount = (
  auth: Pick<AuthInstance, "$context">,
  ref: ConnectionRef
) =>
  Effect.gen(function* () {
    const context = yield* unreadable("context")(() => auth.$context);
    const stored = yield* unreadable("lookup")(() =>
      context.internalAdapter.findAccountByKey({
        accountId: ref.accountId,
        providerId: ref.providerId,
      })
    );
    if (stored === null || stored.userId !== ref.userId) {
      return yield* new ConnectionNotFound();
    }
    return { context, stored };
  });

export const fromStoredRefreshToken =
  (auth: Pick<AuthInstance, "$context">): TokenRequest =>
  (ref) =>
    Effect.gen(function* () {
      const { context, stored } = yield* ownedAccount(auth, ref);
      const sealed = stored.refreshToken;
      if (!sealed) {
        return yield* new TokenUnavailable({ reason: "no refresh token" });
      }
      const plain = yield* unreadable("decrypt")(() =>
        symmetricDecrypt({ key: context.secretConfig, data: sealed })
      );
      return Redacted.make(plain);
    });

export const ConnectionsLive = Layer.effect(
  Connections,
  Effect.map(Auth, (auth) =>
    Connections.of({
      accessToken: traced(
        "accessToken",
        fromAuthApi(auth)((ref) =>
          auth.api.getAccessToken({
            body: { accountId: ref.accountId, userId: ref.userId },
          })
        )
      ),
      refreshAccessToken: traced(
        "refreshAccessToken",
        fromAuthApi(auth)((ref) =>
          auth.api.refreshToken({
            body: { accountId: ref.accountId, userId: ref.userId },
          })
        )
      ),
      refreshToken: traced("refreshToken", fromStoredRefreshToken(auth)),
    })
  )
);

interface ConnectionsMemoryControl {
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
