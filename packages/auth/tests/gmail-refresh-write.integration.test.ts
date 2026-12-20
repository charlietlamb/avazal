import { expect } from "bun:test";
import { Auth, type AuthInstance } from "@avazal/auth";
import {
  Connections,
  ConnectionsLive,
  fromStoredAccessToken,
} from "@avazal/auth/connections/connections";
import { Database } from "@avazal/db/client";
import { account, user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { Effect, Either, Fiber, Layer, Redacted } from "effect";
import { authHarness } from "./auth-test-layer";

const pendingRefresh = () => ({
  requested: Promise.withResolvers<void>(),
  bothRequested: Promise.withResolvers<void>(),
  requests: 0,
  release: Promise.withResolvers<void>(),
});

class FakeGmail extends Effect.Service<FakeGmail>()("FakeGmail", {
  scoped: Effect.acquireRelease(
    Effect.sync(() => {
      let pending: ReturnType<typeof pendingRefresh> | undefined;
      const server = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        async fetch(request) {
          if (new URL(request.url).pathname !== "/token") {
            return Response.json({
              sub: "gmail-test",
              email: "owner@example.test",
            });
          }
          const body = new URLSearchParams(await request.text());
          if (body.get("refresh_token") !== "original-refresh") {
            return Response.json({ error: "invalid_grant" }, { status: 400 });
          }
          const current = pending;
          const attempt = (current?.requests ?? 0) + 1;
          if (current) {
            current.requests += 1;
            current.requested.resolve();
            if (current.requests === 2) {
              current.bothRequested.resolve();
            }
          }
          await current?.release.promise;
          return Response.json({
            access_token: `fake-refreshed-${attempt}`,
            expires_in: 3600,
            refresh_token: "fake-rotated",
            token_type: "Bearer",
          });
        },
      });
      return {
        server,
        holdRefresh: () => {
          pending = pendingRefresh();
          return pending;
        },
      };
    }),
    ({ server }) => Effect.promise(() => server.stop(true))
  ),
}) {}

const harness = Layer.unwrapEffect(
  Effect.map(FakeGmail, ({ server }) =>
    authHarness({
      passwordSignIn: false,
      gmail: {
        clientId: "fake-client",
        clientSecret: Redacted.make("fake-secret"),
        authorizationUrl: new URL("/authorize", server.url).href,
        tokenUrl: new URL("/token", server.url).href,
        userInfoUrl: new URL("/userinfo", server.url).href,
      },
    })
  )
).pipe(Layer.provideMerge(FakeGmail.Default));

interface Connection {
  readonly accountId: string;
  readonly providerId: "gmail";
  readonly userId: string;
}

const refreshers = {
  getAccessToken: (auth: AuthInstance, connection: Connection) =>
    auth.api.getAccessToken({ body: connection }),
  refreshToken: (auth: AuthInstance, connection: Connection) =>
    auth.api.refreshToken({ body: connection }),
  accountInfo: (auth: AuthInstance, connection: Connection) =>
    auth.api.accountInfo({ query: connection }),
};

const seedAccount = Effect.gen(function* () {
  const db = yield* Database;
  const auth = yield* Auth;
  return yield* Effect.promise(async () => {
    const { secretConfig: key } = await auth.$context;
    const now = new Date(0);
    const id = crypto.randomUUID();
    const connection = {
      providerId: "gmail",
      accountId: "gmail-test",
      userId: id,
    } as const;
    const refreshToken = await symmetricEncrypt({
      key,
      data: "original-refresh",
    });
    await db.insert(user).values({
      id: connection.userId,
      name: "Owner",
      email: `${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(account).values({
      ...connection,
      id,
      refreshToken,
      accessTokenExpiresAt: now,
      createdAt: now,
      updatedAt: now,
    });
    return { auth, connection, db, key, row: eq(account.id, id) };
  });
});

type SeededAccount = Effect.Effect.Success<typeof seedAccount>;
type Refresh = (typeof refreshers)[keyof typeof refreshers];

const refuseInvalidatedRefresh = (
  refresh: Refresh,
  invalidate: (seeded: SeededAccount) => Promise<unknown>
) =>
  Effect.gen(function* () {
    const seeded = yield* seedAccount;
    const { auth, connection, db, row } = seeded;
    const fake = yield* FakeGmail;
    yield* Effect.promise(async () => {
      const pending = fake.holdRefresh();
      const result = refresh(auth, connection).then(
        () => "returned token or profile",
        () => "refused"
      );
      try {
        await Promise.race([
          pending.requested.promise,
          result.then((outcome) => {
            throw new Error(`fake Google was not called: ${outcome}`);
          }),
        ]);
        const expected = await invalidate(seeded);
        pending.release.resolve();
        expect(await result).toBe("refused");
        expect(await db.select().from(account).where(row)).toEqual(expected);
      } finally {
        pending.release.resolve();
        await result;
      }
    });
  });

it.live(harness, 60_000)("Gmail refresh write fence", (it) => {
  it.effect(
    "concurrent lookups use the token saved by the winning refresh",
    () =>
      Effect.gen(function* () {
        const { connection } = yield* seedAccount;
        const fake = yield* FakeGmail;
        const connections = yield* Connections.pipe(
          Effect.provide(ConnectionsLive)
        );
        const pending = fake.holdRefresh();
        const outcomes = yield* Effect.fork(
          Effect.all(
            [
              Effect.either(connections.accessToken(connection)),
              Effect.either(connections.refreshAccessToken(connection)),
            ],
            { concurrency: 2 }
          )
        );
        yield* Effect.promise(() => pending.bothRequested.promise);
        pending.release.resolve();
        const [cached, forced] = yield* Fiber.join(outcomes);
        const winner = yield* connections.accessToken(connection);
        expect(["fake-refreshed-1", "fake-refreshed-2"]).toContain(
          Redacted.value(winner)
        );
        expect(cached).toEqual(Either.right(winner));
        expect(forced).toEqual(Either.right(winner));
        expect(pending.requests).toBe(2);
      })
  );

  it.effect("does not recover across a regrant during refresh", () =>
    refuseInvalidatedRefresh(
      (auth, connection) =>
        Effect.runPromise(
          Effect.flatMap(Connections, (connections) =>
            connections.refreshAccessToken(connection)
          ).pipe(
            Effect.provide(ConnectionsLive),
            Effect.provideService(Auth, auth)
          )
        ),
      async ({ db, key, row }) => {
        const accessToken = await symmetricEncrypt({
          key,
          data: "relinked-access",
        });
        return db
          .update(account)
          .set({
            accessToken,
            accessTokenExpiresAt: new Date("2099-01-01"),
          })
          .where(row)
          .returning();
      }
    )
  );

  it.effect(
    "reads a pinned access token only from the selected credential version",
    () =>
      Effect.gen(function* () {
        const { auth, connection, db, key, row } = yield* seedAccount;
        const writeToken = (value: string) =>
          Effect.promise(async () => {
            const accessToken = await symmetricEncrypt({ key, data: value });
            const [credential] = await db
              .update(account)
              .set({ accessToken, accessTokenExpiresAt: null })
              .where(row)
              .returning({
                id: account.id,
                version: account.gmailCredentialVersion,
              });
            if (!credential?.version) {
              throw new Error("expected a credential version");
            }
            return { rowId: credential.id, version: credential.version };
          });
        const read = fromStoredAccessToken(auth, () =>
          Effect.dieMessage("pinned reads must not refresh")
        );
        const original = yield* writeToken("original-access");
        expect(Redacted.value(yield* read(connection, original))).toBe(
          "original-access"
        );
        expect(
          yield* Effect.flip(read(connection, { ...original, rowId: "other" }))
        ).toMatchObject({
          _tag: "TokenUnavailable",
        });
        const replacement = yield* writeToken("replacement-access");
        expect(yield* Effect.flip(read(connection, original))).toMatchObject({
          _tag: "TokenUnavailable",
        });
        expect(Redacted.value(yield* read(connection, replacement))).toBe(
          "replacement-access"
        );
      })
  );

  for (const [route, refresh] of Object.entries(refreshers)) {
    it.effect(
      `rejects ${route} when the stored grant changes during refresh`,
      () =>
        refuseInvalidatedRefresh(refresh, async ({ db, key, row }) => {
          const replacement = await symmetricEncrypt({
            key,
            data: "replacement",
          });
          return db
            .update(account)
            .set({ refreshToken: replacement })
            .where(row)
            .returning();
        })
    );

    it.effect(`persists ${route} on a pre-migration account`, () =>
      Effect.gen(function* () {
        const { auth, connection, db, row } = yield* seedAccount;
        yield* Effect.promise(async () => {
          const [before] = await db
            .update(account)
            .set({ gmailCredentialVersion: null })
            .where(row)
            .returning();
          await refresh(auth, connection);
          const [after] = await db.select().from(account).where(row);
          expect(after?.refreshToken).not.toBe(before?.refreshToken);
          expect(after?.gmailCredentialVersion).not.toBeNull();
          expect(before?.gmailGrantGeneration).not.toBeNull();
          expect(after?.gmailGrantGeneration).toBe(
            before?.gmailGrantGeneration
          );
        });
      })
    );
  }

  for (const [name, values] of [
    [
      "credential replacement with an unchanged refresh token",
      { refreshToken: null },
    ],
    ["scope change", { scope: "replacement-scope" }],
    ["provider identity change", { accountId: "replacement-subject" }],
  ] as const) {
    it.effect(`rotates the grant generation on ${name}`, () =>
      Effect.gen(function* () {
        const { db, row } = yield* seedAccount;
        yield* Effect.promise(async () => {
          const [before] = await db.select().from(account).where(row);
          const [after] = await db
            .update(account)
            .set(
              "refreshToken" in values
                ? { refreshToken: before?.refreshToken ?? null }
                : values
            )
            .where(row)
            .returning();
          expect(after?.gmailGrantGeneration).toBeString();
          expect(after?.gmailGrantGeneration).not.toBe(
            before?.gmailGrantGeneration
          );
        });
      })
    );
  }

  it.effect(
    "does not return a refresh after the linked account is removed",
    () =>
      refuseInvalidatedRefresh(
        refreshers.getAccessToken,
        async ({ db, row }) => {
          await db.delete(account).where(row);
          return [];
        }
      )
  );
});
