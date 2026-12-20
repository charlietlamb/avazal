import { symmetricDecrypt } from "better-auth/crypto";
import {
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { Auth, type AuthInstance, GMAIL_PROVIDER_ID } from "../auth";

class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  "ConnectionNotFound",
  {}
) {}

export class TokenUnavailable extends Schema.TaggedError<TokenUnavailable>()(
  "TokenUnavailable",
  { reason: Schema.String }
) {}

const EXPIRY_MARGIN_MS = 5000;

export interface ConnectionRef {
  readonly accountId: string;
  readonly providerId: string;
  readonly userId: string;
}

export interface CredentialPin {
  readonly rowId: string;
  readonly version: string;
}

type TokenRequest = (
  ref: ConnectionRef
) => Effect.Effect<
  Redacted.Redacted<string>,
  ConnectionNotFound | TokenUnavailable
>;

export interface ConnectionsShape {
  readonly accessToken: (
    ref: ConnectionRef,
    pin?: CredentialPin
  ) => ReturnType<TokenRequest>;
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
  (name: string, request: ConnectionsShape["accessToken"]) =>
  (ref: ConnectionRef, pin?: CredentialPin) =>
    request(ref, pin).pipe(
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

type AuthContext = Awaited<AuthInstance["$context"]>;

interface StoredTokens {
  readonly accessToken: string | null;
  readonly accessTokenExpiresAt: Date | string | null;
  readonly gmailCredentialVersion: string | null;
  readonly gmailGrantGeneration: string | null;
  readonly id: string;
  readonly refreshToken: string | null;
}

const findTokens = <Field extends keyof StoredTokens>(
  context: AuthContext,
  ref: ConnectionRef,
  select: readonly Field[],
  pin?: CredentialPin
) =>
  context.adapter.findOne<Pick<StoredTokens, Field>>({
    model: "account",
    where: [
      { field: "accountId", value: ref.accountId },
      { field: "providerId", value: ref.providerId },
      { field: "userId", value: ref.userId },
      ...(pin === undefined
        ? []
        : [
            { field: "id", value: pin.rowId },
            { field: "gmailCredentialVersion", value: pin.version },
          ]),
    ],
    select: [...select],
  });

const isFresh = (expiresAt: Date | string | null, now: number) =>
  !expiresAt || new Date(expiresAt).getTime() - now >= EXPIRY_MARGIN_MS;

const accessFields = ["accessToken", "accessTokenExpiresAt"] as const;
const versionFields = [
  "id",
  "gmailCredentialVersion",
  "gmailGrantGeneration",
] as const;

const decryptFreshAccessToken = async (
  context: AuthContext,
  stored: Pick<StoredTokens, (typeof accessFields)[number]> | null,
  now: number
) =>
  stored?.accessToken && isFresh(stored.accessTokenExpiresAt, now)
    ? Redacted.make(
        await symmetricDecrypt({
          key: context.secretConfig,
          data: stored.accessToken,
        })
      )
    : undefined;

const storedAccessToken = (auth: Pick<AuthInstance, "$context">) =>
  Effect.fn("Connections.storedAccessToken")(function* (
    ref: ConnectionRef,
    pin?: CredentialPin
  ) {
    const now = yield* Clock.currentTimeMillis;
    return yield* Effect.tryPromise(async () => {
      const context = await auth.$context;
      const stored = await findTokens(context, ref, accessFields, pin);
      return decryptFreshAccessToken(context, stored, now);
    });
  });

export const fromStoredAccessToken =
  (
    auth: Pick<AuthInstance, "$context">,
    refresh: TokenRequest
  ): ConnectionsShape["accessToken"] =>
  (ref, pin) =>
    storedAccessToken(auth)(ref, pin).pipe(
      Effect.option,
      Effect.map(Option.flatMap(Option.fromNullable)),
      Effect.flatMap(
        Option.match({
          onNone: () =>
            pin === undefined
              ? refresh(ref)
              : Effect.fail(
                  new TokenUnavailable({ reason: "pinned token unavailable" })
                ),
          onSome: Effect.succeed,
        })
      )
    );

export const fromStoredRefreshToken =
  (auth: Pick<AuthInstance, "$context">): TokenRequest =>
  (ref) =>
    Effect.gen(function* () {
      const context = yield* unreadable("context")(() => auth.$context);
      const stored = yield* unreadable("lookup")(() =>
        findTokens(context, ref, ["refreshToken"])
      );
      if (stored === null) {
        return yield* new ConnectionNotFound();
      }
      const sealed = stored.refreshToken;
      if (!sealed) {
        return yield* new TokenUnavailable({ reason: "no refresh token" });
      }
      const plain = yield* unreadable("decrypt")(() =>
        symmetricDecrypt({ key: context.secretConfig, data: sealed })
      );
      return Redacted.make(plain);
    });

const recoverConcurrentRefresh =
  (auth: AuthInstance, request: TokenRequest): TokenRequest =>
  (ref) => {
    if (ref.providerId !== GMAIL_PROVIDER_ID) {
      return request(ref);
    }
    return Effect.gen(function* () {
      const before = yield* Effect.option(
        Effect.tryPromise(async () =>
          findTokens(await auth.$context, ref, versionFields)
        )
      ).pipe(Effect.map(Option.getOrNull));
      return yield* request(ref).pipe(
        Effect.catchTag("TokenUnavailable", (error) =>
          Effect.gen(function* () {
            if (
              !before?.gmailGrantGeneration ||
              (error.reason !== "FAILED_TO_GET_ACCESS_TOKEN" &&
                error.reason !== "FAILED_TO_REFRESH_ACCESS_TOKEN")
            ) {
              return yield* error;
            }
            const now = yield* Clock.currentTimeMillis;
            const recovered = yield* Effect.option(
              Effect.tryPromise(async () => {
                const context = await auth.$context;
                const current = await findTokens(context, ref, [
                  ...versionFields,
                  ...accessFields,
                ]);
                return current?.id === before.id &&
                  current.gmailGrantGeneration ===
                    before.gmailGrantGeneration &&
                  current.gmailCredentialVersion !==
                    before.gmailCredentialVersion
                  ? decryptFreshAccessToken(context, current, now)
                  : undefined;
              })
            ).pipe(Effect.map(Option.getOrUndefined));
            return recovered ?? (yield* error);
          })
        )
      );
    });
  };

export const ConnectionsLive = Layer.effect(
  Connections,
  Effect.map(Auth, (auth) =>
    Connections.of({
      accessToken: traced(
        "accessToken",
        fromStoredAccessToken(
          auth,
          recoverConcurrentRefresh(
            auth,
            fromAuthApi((ref) => auth.api.getAccessToken({ body: ref }))
          )
        )
      ),
      refreshAccessToken: traced(
        "refreshAccessToken",
        recoverConcurrentRefresh(
          auth,
          fromAuthApi((ref) => auth.api.refreshToken({ body: ref }))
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
