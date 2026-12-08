import { expect, test } from "bun:test";
import { slackSourceUrl } from "../../src/triggers/slack-source-url";

const path = "/app_redirect?team=T1&channel=C2&message_ts=1777777777.000001";
const source = `https://slack.com${path}`;

test("Slack link uses only encoded canonical message coordinates", () => {
  expect(slackSourceUrl(`${source}&extra=%3E%3C!channel%3E#ignored`)).toBe(
    source
  );
});

test.each([
  `https://slack.com.example.test${path}`,
  `http://slack.com${path}`,
  `${source}%7C%3C!channel%3E`,
  "https://slack.com/app_redirect?team=T1&channel=C2",
])("rejects non-message and mrkdwn lookalike links (%#)", (url) => {
  expect(slackSourceUrl(url)).toBeUndefined();
});
