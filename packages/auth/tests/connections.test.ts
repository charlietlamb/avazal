import { describe, expect, test } from "bun:test";
import { symmetricEncrypt } from "better-auth/crypto";
import { Effect, Redacted } from "effect";
import { Auth, type AuthInstance } from "../src/auth";
import {
  Connections,
  ConnectionsLive,
  fromStoredRefreshToken,
} from "../src/connections/connections";

const SECRET = "connections-test-secret-connections-test";
const REF = { accountId: "acct_1", providerId: "gmail", userId: "user_1" };

interface StoredAccount {
  readonly refreshToken: string | null;
  readonly userId: string;
}

const authWith = (
  find: (key: {
    accountId: string;
    providerId: string;
  }) => Promise<StoredAccount | null>
): Pick<AuthInstance, "$context"> =>
  ({
    $context: Promise.resolve({
      secretConfig: SECRET,
      internalAdapter: { findAccountByKey: find },
    }),
  }) as unknown as Pick<AuthInstance, "$context">;

const read = (find: Parameters<typeof authWith>[0]) =>
  Effect.runPromise(
    fromStoredRefreshToken(authWith(find))(REF).pipe(
      Effect.map(Redacted.value),
      Effect.catchAll((error) => Effect.succeed(error))
    )
  );

describe("stored refresh tokens", () => {
  test("decrypts the account's refresh token", async () => {
    const sealed = await symmetricEncrypt({ key: SECRET, data: "refresh-1" });
    expect(
      await read((key) => {
        expect(key).toEqual({
          accountId: REF.accountId,
          providerId: REF.providerId,
        });
        return Promise.resolve({ refreshToken: sealed, userId: REF.userId });
      })
    ).toBe("refresh-1");
  });

  test("a missing account is not found", async () => {
    expect(await read(() => Promise.resolve(null))).toMatchObject({
      _tag: "ConnectionNotFound",
    });
  });

  test("another user's account is not found", async () => {
    expect(
      await read(() => Promise.resolve({ refreshToken: "x", userId: "user_2" }))
    ).toMatchObject({ _tag: "ConnectionNotFound" });
  });

  test("an account without a refresh token says so", async () => {
    expect(
      await read(() =>
        Promise.resolve({ refreshToken: null, userId: REF.userId })
      )
    ).toMatchObject({ _tag: "TokenUnavailable", reason: "no refresh token" });
  });

  test("a lookup or decrypt failure is unreadable", async () => {
    const unreadable = {
      _tag: "TokenUnavailable",
      reason: "refresh token unreadable",
    };
    expect(
      await read(() => Promise.reject(new Error("connection refused")))
    ).toMatchObject(unreadable);
    expect(
      await read(() =>
        Promise.resolve({ refreshToken: "not-sealed", userId: REF.userId })
      )
    ).toMatchObject(unreadable);
  });
});

describe.each([
  "accessToken",
  "refreshAccessToken",
] as const)("%s", (method) => {
  const request = async (stored: StoredAccount | null, fail = false) => {
    const calls: unknown[] = [];
    const run = (input: unknown) => {
      calls.push(input);
      return fail
        ? Promise.reject({ body: { code: "FAILED_TO_GET_ACCESS_TOKEN" } })
        : Promise.resolve({ accessToken: "access-1" });
    };
    const auth = {
      ...authWith(() => Promise.resolve(stored)),
      api: { getAccessToken: run, refreshToken: run },
    } as unknown as AuthInstance;
    const result = await Effect.runPromise(
      Effect.flatMap(Connections, (connections) =>
        connections[method](REF)
      ).pipe(
        Effect.map(Redacted.value),
        Effect.catchAll((error) => Effect.succeed(error)),
        Effect.provide(ConnectionsLive),
        Effect.provideService(Auth, auth)
      )
    );
    return { result, calls };
  };

  test("uses the owned local account row ID", async () => {
    const stored = { id: "row_1", userId: REF.userId, refreshToken: null };
    expect(await request(stored)).toEqual({
      result: "access-1",
      calls: [{ body: { accountId: "row_1", userId: REF.userId } }],
    });
  });

  test("does not request tokens for missing or foreign accounts", async () => {
    for (const stored of [null, { userId: "other", refreshToken: null }]) {
      const { result, calls } = await request(stored);
      expect(result).toMatchObject({ _tag: "ConnectionNotFound" });
      expect(calls).toEqual([]);
    }
  });

  test("preserves token request failures", async () => {
    const stored = { id: "row_1", userId: REF.userId, refreshToken: null };
    expect((await request(stored, true)).result).toMatchObject({
      _tag: "TokenUnavailable",
      reason: "FAILED_TO_GET_ACCESS_TOKEN",
    });
  });
});
