import { expect, test } from "bun:test";
import { slackOwnerText } from "../../src/triggers/slack-owner-text";

test("keeps event text and names from injecting Slack markup or new lines", () => {
  const link = {
    url: "https://slack.com/app_redirect?team=T1&channel=C1&message_ts=1770000000.000001",
    label: "Open in Slack",
  };
  expect(
    slackOwnerText(
      {
        reply: true,
        channelName: "shipped",
        authorName: "Maya\n<@U123>",
        messageText:
          "Build &amp; tests passed\n<!channel> <@U123|Sam> <https://example.test|details> &lt;#C123&gt;",
      },
      link
    )
  ).toBe(
    `Maya &lt;@U123&gt; replied in #shipped\n> Build &amp; tests passed @channel @Sam details &lt;#C123&gt;\n<${link.url}|Open in Slack>`
  );
});

test("bounds the excerpt without splitting emoji and uses a sparse heading", () => {
  expect(
    slackOwnerText(
      { reply: false, channelName: "shipped", messageText: "" },
      undefined
    )
  ).toBe("New in #shipped");
  expect(
    slackOwnerText({ reply: false, messageText: "🎉".repeat(181) }, undefined)
  ).toBe(`New in Slack\n> ${"🎉".repeat(179)}…`);
});
