import { describe, expect, test } from "bun:test";
import { SLACK_TOKEN } from "@avazal/slack/canvas/canvas-tokens";
import {
  NO_LABELS,
  readSlackToken,
  type SlackTokenLabels,
  slackTokenText,
} from "@/documents/slack/slack-tokens";

const NOW = new Date("2026-10-20T12:00:00Z");

const LABELS: SlackTokenLabels = {
  channel: (id) => (id === "C024BE91L" ? "general" : undefined),
  member: (id) => (id === "U0123ABC" ? "Maya Chen" : undefined),
};

const text = (raw: string, labels = NO_LABELS) =>
  slackTokenText(readSlackToken(raw), labels, NOW);

describe("Slack tokens in documents", () => {
  test("finds every token kind and skips HTML", () => {
    const markdown =
      "<@U1> <#C2|x> <!here> <!subteam^S3|@t> <!date^1^{date}|d> ![](slack_date:2026-10-27) ![](https://x.com/a.png) <!-- c --> <!DOCTYPE html> <b>";
    expect(markdown.match(SLACK_TOKEN)).toEqual([
      "<@U1>",
      "<#C2|x>",
      "<!here>",
      "<!subteam^S3|@t>",
      "<!date^1^{date}|d>",
      "![](slack_date:2026-10-27)",
    ]);
  });

  test.each([
    ["<@U0123ABC>", LABELS, "@Maya Chen"],
    ["<@U0999>", LABELS, "@U0999"],
    ["<@U0999|maya>", LABELS, "@maya"],
    ["<#C024BE91L>", LABELS, "#general"],
    ["<#C0999|random>", LABELS, "#random"],
    ["<#C0999>", NO_LABELS, "#C0999"],
    ["<!here>", NO_LABELS, "@here"],
    ["<!channel|channel>", NO_LABELS, "@channel"],
    ["<!subteam^S0614TZR7|@design>", NO_LABELS, "@design"],
    ["<!date^1792929600^{date_num}|25 Oct>", NO_LABELS, "2026-10-25"],
    ["<!date^nope^{date_num}|26 Oct>", NO_LABELS, "26 Oct"],
    ["<!date^1792922400^Due soon|26 Oct>", NO_LABELS, "26 Oct"],
    ["![](slack_date:2026-10-27)", NO_LABELS, "27 October 2026"],
    ["![](slack_date:2026-10-21)", NO_LABELS, "Tomorrow"],
    ["![](slack_date:2026-02-30)", NO_LABELS, "2026-02-30"],
  ])("labels %s", (raw, labels, expected) => {
    expect(text(raw, labels)).toBe(expected);
  });
});
