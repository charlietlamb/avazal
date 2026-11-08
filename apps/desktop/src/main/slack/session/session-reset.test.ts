import { describe, expect, test } from "bun:test";
import { slackResetFor } from "./session-reset";

const result = (method: string, pathname: string, ok = true) => ({
  method,
  pathname,
  ok,
});

describe("slack session reset", () => {
  test("clears on Avazal sign-out and on removing a chat account", () => {
    expect([
      slackResetFor(result("POST", "/api/auth/sign-out")),
      slackResetFor(result("POST", "/api/auth/multi-session/revoke")),
      slackResetFor(result("DELETE", "/v1/chat/accounts/chac_1")),
    ]).toEqual(["signed_out", "signed_out", "account_removed"]);
  });

  test("ignores failures and unrelated calls", () => {
    expect([
      slackResetFor(result("POST", "/api/auth/sign-out", false)),
      slackResetFor(result("GET", "/v1/chat/accounts/chac_1")),
      slackResetFor(result("DELETE", "/v1/chat/accounts/chac_1/extra")),
      slackResetFor(result("POST", "/api/auth/get-session")),
    ]).toEqual([null, null, null, null]);
  });
});
