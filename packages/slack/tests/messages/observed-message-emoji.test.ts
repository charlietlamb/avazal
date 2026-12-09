import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { hasObservedMessageEmoji } from "../../src/provider/reads/observed-message-emoji";
import { MessageReactionsGet } from "../../src/schemas/responses";

const channel = ExternalId.make("C0PARTNER");
const ts = ExternalId.make("1234567890.000100");
const name = "partner-wave";
const url = "https://emoji.slack-edge.com/T0PARTNER/partner-wave/abc.png";
const decode = Schema.decodeUnknownSync(MessageReactionsGet);

const blocks = [
  {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "emoji", name, display_url: url }],
      },
    ],
  },
];

test("requires the exact channel, message, emoji name and image from Slack", () => {
  const response = decode({
    type: "message",
    channel,
    message: { ts, blocks },
  });

  expect(hasObservedMessageEmoji(response, channel, ts, name, url)).toBe(true);
  expect(
    hasObservedMessageEmoji(response, ExternalId.make("C0OTHER"), ts, name, url)
  ).toBe(false);
  expect(
    hasObservedMessageEmoji(
      response,
      channel,
      ExternalId.make("1234567890.000200"),
      name,
      url
    )
  ).toBe(false);
  expect(hasObservedMessageEmoji(response, channel, ts, "wave", url)).toBe(
    false
  );
  expect(
    hasObservedMessageEmoji(
      response,
      channel,
      ts,
      name,
      url.replace("abc", "def")
    )
  ).toBe(false);
});

test("recognizes a provider reaction only when Slack includes its image", () => {
  const reaction = { name, count: 1 };
  const observed = (reactions: readonly unknown[]) =>
    hasObservedMessageEmoji(
      decode({ type: "message", channel, message: { ts, reactions } }),
      channel,
      ts,
      name,
      url
    );

  expect(observed([{ ...reaction, url }])).toBe(true);
  expect(observed([reaction])).toBe(false);
});

test.each([
  "ekm_access_denied",
  "tombstone",
  "message_deleted",
])("rejects a Slack message marked %s", (subtype) => {
  const response = decode({
    type: "message",
    channel,
    message: { ts, subtype, blocks },
  });
  expect(hasObservedMessageEmoji(response, channel, ts, name, url)).toBe(false);
});
