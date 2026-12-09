import { expect, test } from "bun:test";
import { keepSlackLinkLabels } from "./slack-links";

const message =
  "https://slack.com/app_redirect?team=T1&channel=C1&message_ts=1796754991.107719";

test("a labelled Slack message link keeps its label outside the link", () => {
  expect(
    keepSlackLinkLabels(`merged 18:16, <${message}|swap done 18:36>, 6/6`)
  ).toBe(`merged 18:16, swap done 18:36 (<${message}|link>), 6/6`);
  expect(
    keepSlackLinkLabels(
      "<https://acme.slack.com/archives/C1/p1796754991107719|Jo's update>"
    )
  ).toBe(
    "Jo's update (<https://acme.slack.com/archives/C1/p1796754991107719|link>)"
  );
});

test("channel labels and links outside Slack are left alone", () => {
  const text = [
    `<${message}|#shipped>`,
    "<https://github.com/acme/app/pull/6902|PR 6902>",
    `<${message}>`,
  ].join(" ");
  expect(keepSlackLinkLabels(text)).toBe(text);
});
