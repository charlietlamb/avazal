import { describe, expect, test } from "bun:test";
import { slackHosted } from "../../src/provider/files/slack-files";

describe("slackHosted", () => {
  test("sends the user's token only to Slack's own file hosts", () => {
    expect([
      slackHosted("https://files.slack.com/files-pri/T1-F1/report.pdf"),
      slackHosted("https://files-edu.slack.com/files-tmb/T1-F1/a_480.png"),
      slackHosted("https://slack-files.com/T1-F1-abc"),
      slackHosted("https://docs.google.com/document/d/1"),
      slackHosted("https://files.slack.com.evil.example/x"),
      slackHosted("https://evilslack.com/x"),
      slackHosted("http://files.slack.com/x"),
      slackHosted("not a url"),
    ]).toEqual([true, true, true, false, false, false, false, false]);
  });

  test("also trusts the configured Slack API origin", () => {
    const api = "http://127.0.0.1:4010/api";
    expect([
      slackHosted("http://127.0.0.1:4010/files-pri/F1", api),
      slackHosted("http://127.0.0.1:4011/files-pri/F1", api),
      slackHosted("https://files.slack.com/files-pri/T1-F1/a.pdf", api),
    ]).toEqual([true, false, true]);
  });
});
