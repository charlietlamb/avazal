import { describe, expect, test } from "bun:test";
import { readSlackAgentToken } from "@avazal/ledger/api/slack-agent-token";
import { ledgerToken } from "../agent/lib/ledger-auth";

const SECRET = "agent-secret";
const NOW = 1_800_000_000_000;

describe("ledgerToken", () => {
  test("signs the Slack user who asked", () => {
    const token = ledgerToken(
      SECRET,
      { type: "user", id: "slack:T01:U02" },
      NOW
    );
    expect(readSlackAgentToken(SECRET, token, NOW)).toEqual({
      teamId: "T01",
      userId: "U02",
    });
  });

  test("refuses anyone who is not a Slack user", () => {
    for (const principal of [
      { type: "app" },
      { type: "user", id: "slack:T01:bot:B03" },
      { type: "user", id: "web:someone" },
    ] as const) {
      expect(() => ledgerToken(SECRET, principal, NOW)).toThrow(
        "Only a Slack user can ask the Ledger."
      );
    }
  });

  test("refuses to sign without a secret", () => {
    expect(() =>
      ledgerToken(undefined, { type: "user", id: "slack:T01:U02" }, NOW)
    ).toThrow("LEDGER_AGENT_TOKEN is not set.");
  });
});
