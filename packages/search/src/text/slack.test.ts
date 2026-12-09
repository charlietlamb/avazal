import { expect, test } from "bun:test";
import {
  escapeMrkdwn,
  parseSlackLink,
  slackRedirectUrl,
  unescapeMrkdwn,
} from "./slack";

test("mrkdwn control characters escape and unescape as one pair", () => {
  const text = "<!channel> & <https://x.test|y>";
  expect(escapeMrkdwn(text)).toBe(
    "&lt;!channel&gt; &amp; &lt;https://x.test|y&gt;"
  );
  expect(unescapeMrkdwn(escapeMrkdwn(text))).toBe(text);
  expect(unescapeMrkdwn("&amp;lt;")).toBe("&lt;");
});

test("a redirect link built for a message parses back to that message", () => {
  const url = slackRedirectUrl("T123", "C456", "1720000000.123456");
  expect(url).toBe(
    "https://slack.com/app_redirect?team=T123&channel=C456&message_ts=1720000000.123456"
  );
  expect(parseSlackLink(url)).toEqual({
    team: "T123",
    domain: null,
    channel: "C456",
    thread: null,
    message: "1720000000.123456",
  });
  expect(slackRedirectUrl("T123", "C456")).toBe(
    "https://slack.com/app_redirect?team=T123&channel=C456"
  );
});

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
