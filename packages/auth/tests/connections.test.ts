import { describe, expect, test } from "bun:test";
import { symmetricEncrypt } from "better-auth/crypto";
import { Effect, Redacted } from "effect";
import type { AuthInstance } from "../src/auth";
import { fromStoredRefreshToken } from "../src/connections/connections";

const SECRET = "connections-test-secret-connections-test";
const REF = { accountId: "acct_1", providerId: "gmail", userId: "user_1" };

interface StoredAccount {
  readonly refreshToken: string | null;
  readonly userId: string;
}

const authWith = (
  find: () => Promise<StoredAccount | null>
): Pick<AuthInstance, "$context"> =>
  ({
    $context: Promise.resolve({
      secretConfig: SECRET,
      internalAdapter: { findAccountByProviderId: find },
    }),
  }) as unknown as Pick<AuthInstance, "$context">;

const read = (find: () => Promise<StoredAccount | null>) =>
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
      await read(() =>
        Promise.resolve({ refreshToken: sealed, userId: REF.userId })
      )
    ).toBe("refresh-1");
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
