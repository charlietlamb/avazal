import { describe, expect, test } from "bun:test";
import {
  type DeviceSession,
  deviceAccounts,
  hasOtherAccount,
  signOutAccount,
} from "@/lib/auth/device-accounts";

const device = (id: string, email: string, name = ""): DeviceSession => ({
  session: { token: `token-${id}` },
  user: { id, email, name },
});

const charlie = device("u1", "charlie@avazal.com", "Charlie Lamb");
const work = device("u2", "charlie@useautumn.com", "Charlie Work");

describe("deviceAccounts", () => {
  test("marks the active account and keeps a stable order by email", () => {
    expect(deviceAccounts([work, charlie], work)).toEqual([
      {
        active: false,
        email: "charlie@avazal.com",
        image: null,
        name: "Charlie Lamb",
        token: "token-u1",
      },
      {
        active: true,
        email: "charlie@useautumn.com",
        image: null,
        name: "Charlie Work",
        token: "token-u2",
      },
    ]);
  });

  test("lists the active account even before the device list loads", () => {
    expect(deviceAccounts([], charlie).map((account) => account.email)).toEqual(
      ["charlie@avazal.com"]
    );
  });

  test("does not list the active account twice", () => {
    expect(deviceAccounts([charlie, work], charlie)).toHaveLength(2);
  });

  test("falls back to the email when an account has no name", () => {
    const [account] = deviceAccounts([], device("u3", "sam@avazal.com"));
    expect(account?.name).toBe("sam@avazal.com");
  });

  test("is empty while signed out", () => {
    expect(deviceAccounts([], null)).toEqual([]);
  });
});

describe("hasOtherAccount", () => {
  test("is true only when another user is signed in on this device", () => {
    expect(hasOtherAccount([charlie], "u1")).toBe(false);
    expect(hasOtherAccount([charlie, work], "u1")).toBe(true);
    expect(hasOtherAccount([], "u1")).toBe(false);
  });
});

const signOutCalls = (
  listed: () => Promise<readonly DeviceSession[]>,
  current: DeviceSession | null = charlie
) => {
  const calls: string[] = [];
  return {
    calls,
    run: () =>
      signOutAccount({
        current: () => Promise.resolve(current),
        listed,
        revoke: (token) => Promise.resolve(calls.push(`revoke ${token}`)),
        signOutDevice: () => Promise.resolve(calls.push("signOutDevice")),
      }),
  };
};

describe("signOutAccount", () => {
  test("revokes only this account when another stays signed in", async () => {
    const { calls, run } = signOutCalls(() => Promise.resolve([charlie, work]));
    await run();
    expect(calls).toEqual(["revoke token-u1"]);
  });

  test("signs the device out when this is the only account", async () => {
    const { calls, run } = signOutCalls(() => Promise.resolve([charlie]));
    await run();
    expect(calls).toEqual(["signOutDevice"]);
  });

  test("revokes only this account when the device list fails", async () => {
    const { calls, run } = signOutCalls(() =>
      Promise.reject(new Error("offline"))
    );
    await run();
    expect(calls).toEqual(["revoke token-u1"]);
  });

  test("signs the device out when there is no current session", async () => {
    const { calls, run } = signOutCalls(
      () => Promise.reject(new Error("offline")),
      null
    );
    await run();
    expect(calls).toEqual(["signOutDevice"]);
  });
});
