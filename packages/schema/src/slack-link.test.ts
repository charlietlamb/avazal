import { expect, test } from "bun:test";
import { parseSlackLink } from "./slack-link";

test("Slack client, permalink and redirect URLs retain their target", () => {
  expect(parseSlackLink("https://app.slack.com/client/T123/C456")).toEqual({
    team: "T123",
    domain: null,
    channel: "C456",
    thread: null,
    message: null,
  });
  expect(
    parseSlackLink(
      "https://avazal.slack.com/archives/C456/p1720000000123456?thread_ts=1710000000.000001"
    )
  ).toEqual({
    team: null,
    domain: "avazal",
    channel: "C456",
    thread: "1710000000.000001",
    message: "1720000000.123456",
  });
  expect(
    parseSlackLink("https://avazal.slack.com/archives/C456/p1720000000123456")
      ?.message
  ).toBe("1720000000.123456");
  expect(
    parseSlackLink("https://slack.com/app_redirect?team=T123&channel=C456")
      ?.channel
  ).toBe("C456");
});

test("ordinary links and lookalike hosts do not enter Slack routing", () => {
  for (const url of [
    "https://slack.com.evil.test/archives/C1",
    "https://evil.test/client/T1/C1",
    "https://api.slack.com/docs",
    "https://app.slack.com@evil.test/client/T1/C1",
    "javascript:alert(1)",
    "http://app.slack.com/client/T1/C1",
  ]) {
    expect(parseSlackLink(url)).toBeNull();
  }
});
