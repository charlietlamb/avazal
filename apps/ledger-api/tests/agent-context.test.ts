import { describe, expect, test } from "bun:test";
import { nowIn } from "../agent/instructions/now";
import { slackAskerOf } from "../agent/lib/ledger-auth";
import { withoutMention } from "../src/agent/slack-agent-live";

const NOW = new Date("2026-12-08T23:30:00Z");

describe("the agent's context", () => {
  test("states the time in the asker's zone, past midnight where it is", () => {
    const text = nowIn(NOW, "Asia/Tokyo");
    expect(text).toContain("Wednesday 9 December 2026");
    expect(text).toContain("08:30");
    expect(text).toContain("Asia/Tokyo");
  });

  test("falls back to UTC for an unknown zone", () => {
    expect(nowIn(NOW, "Mars/Olympus")).toContain(
      "Tuesday 8 December 2026 at 23:30 in UTC"
    );
  });

  test("drops the bot's mention from a question", () => {
    expect(withoutMention("<@UBOT> what changed? <@UBOT>", "UBOT")).toBe(
      "what changed?"
    );
    expect(withoutMention("ask <@UOTHER>", "UBOT")).toBe("ask <@UOTHER>");
  });

  test("only Slack users can ask", () => {
    expect(slackAskerOf({ type: "user", id: "slack:T1:U2" })).toEqual({
      teamId: "T1",
      userId: "U2",
    });
    for (const principal of [
      { type: "app" },
      { type: "service", id: "slack:T1:U2" },
      { type: "user", id: "slack:T1:U2:extra" },
    ]) {
      expect(() => slackAskerOf(principal)).toThrow();
    }
  });
});
