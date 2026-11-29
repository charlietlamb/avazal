import { describe, expect, test } from "bun:test";
import { symmetricEncrypt } from "better-auth/crypto";
import { Effect, Redacted } from "effect";
import type { AuthInstance } from "../src/auth";
import {
  fromStoredAccessToken,
  fromStoredRefreshToken,
} from "../src/connections/connections";

const SECRET = "connections-test-secret-connections-test";
const REF = { accountId: "acct_1", providerId: "gmail", userId: "user_1" };
const HOUR_MS = 3_600_000;

type Stored = Record<string, unknown> | null;

interface FindOne {
  readonly model: string;
  readonly select?: readonly string[];
  readonly where: readonly { readonly field: string; readonly value: string }[];
}

type Find = (query: FindOne) => Promise<Stored>;

const authWith = (find: Find): Pick<AuthInstance, "$context"> =>
  ({
    $context: Promise.resolve({
      secretConfig: SECRET,
      adapter: { findOne: find },
    }),
  }) as unknown as Pick<AuthInstance, "$context">;

const settle = <E>(effect: Effect.Effect<Redacted.Redacted<string>, E>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.map(Redacted.value),
      Effect.catchAll((error) => Effect.succeed(error))
    )
  );

const readRefresh = (find: Find) =>
  settle(fromStoredRefreshToken(authWith(find))(REF));

describe("stored refresh tokens", () => {
  test("decrypts the account's refresh token", async () => {
    const sealed = await symmetricEncrypt({ key: SECRET, data: "refresh-1" });
    expect(
      await readRefresh(() => Promise.resolve({ refreshToken: sealed }))
    ).toBe("refresh-1");
  });

  test("reads only the refresh token of the user's own account", async () => {
    const queries: FindOne[] = [];
    await readRefresh((query) => {
      queries.push(query);
      return Promise.resolve(null);
    });
    expect(queries).toEqual([
      {
        model: "account",
        select: ["refreshToken"],
        where: [
          { field: "accountId", value: REF.accountId },
          { field: "providerId", value: REF.providerId },
          { field: "userId", value: REF.userId },
        ],
      },
    ]);
  });

  test("a missing account is not found", async () => {
    expect(await readRefresh(() => Promise.resolve(null))).toMatchObject({
      _tag: "ConnectionNotFound",
    });
  });

  test("an account without a refresh token says so", async () => {
    expect(
      await readRefresh(() => Promise.resolve({ refreshToken: null }))
    ).toMatchObject({ _tag: "TokenUnavailable", reason: "no refresh token" });
  });

  test("a lookup or decrypt failure is unreadable", async () => {
    const unreadable = {
      _tag: "TokenUnavailable",
      reason: "refresh token unreadable",
    };
    expect(
      await readRefresh(() => Promise.reject(new Error("connection refused")))
    ).toMatchObject(unreadable);
    expect(
      await readRefresh(() => Promise.resolve({ refreshToken: "not-sealed" }))
    ).toMatchObject(unreadable);
  });
});

const readAccess = async (find: Find) => {
  let refreshed = 0;
  const token = await settle(
    fromStoredAccessToken(authWith(find), () => {
      refreshed += 1;
      return Effect.succeed(Redacted.make("refreshed"));
    })(REF)
  );
  return { refreshed, token };
};

describe("stored access tokens", () => {
  test("a live token is decrypted from a narrow read without refreshing", async () => {
    const sealed = await symmetricEncrypt({ key: SECRET, data: "access-1" });
    const queries: FindOne[] = [];
    const found = await readAccess((query) => {
      queries.push(query);
      return Promise.resolve({
        accessToken: sealed,
        accessTokenExpiresAt: new Date(Date.now() + HOUR_MS),
      });
    });
    expect(found).toEqual({ refreshed: 0, token: "access-1" });
    expect(queries.map(({ select }) => select)).toEqual([
      ["accessToken", "accessTokenExpiresAt"],
    ]);
  });

  test("a token without an expiry is live", async () => {
    const sealed = await symmetricEncrypt({ key: SECRET, data: "access-2" });
    expect(
      await readAccess(() =>
        Promise.resolve({ accessToken: sealed, accessTokenExpiresAt: null })
      )
    ).toEqual({ refreshed: 0, token: "access-2" });
  });

  test("an expiring, missing, unreadable or unfound token falls back to the refresh", async () => {
    const sealed = await symmetricEncrypt({ key: SECRET, data: "access-3" });
    const lookups: Find[] = [
      () =>
        Promise.resolve({
          accessToken: sealed,
          accessTokenExpiresAt: new Date(Date.now() + 1000),
        }),
      () => Promise.resolve({ accessToken: null, accessTokenExpiresAt: null }),
      () =>
        Promise.resolve({
          accessToken: "not-sealed",
          accessTokenExpiresAt: null,
        }),
      () => Promise.resolve(null),
      () => Promise.reject(new Error("connection refused")),
    ];
    for (const lookup of lookups) {
      expect(await readAccess(lookup)).toEqual({
        refreshed: 1,
        token: "refreshed",
      });
    }
  });
});
