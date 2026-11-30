import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { messageAuthor } from "../../src/mapping/messages/author";
import { SlackMessage } from "../../src/schemas/messages/message";

const author = (raw: Record<string, unknown>) =>
  messageAuthor(
    Schema.decodeUnknownSync(SlackMessage)({
      ts: "1792793579.404809",
      ...raw,
    })
  );
const id = (value: string) => ExternalId.make(value);
const icon = "https://a.slack-edge.com/80588/img/slackbot_72.png";

describe("Slackbot authors", () => {
  test("identifies system-user messages without bot metadata", () => {
    expect(author({ user: "USLACKBOT" })).toEqual({
      _tag: "App",
      appId: id("USLACKBOT"),
      memberId: id("USLACKBOT"),
      name: "Slackbot",
      iconUrl: icon,
      iconEmoji: null,
    });
  });

  test("names sparse reminder bot messages and keeps the provider id", () => {
    expect(
      author({ subtype: "bot_message", user: "USLACKBOT", bot_id: "B01" })
    ).toEqual({
      _tag: "App",
      appId: id("B01"),
      botId: id("B01"),
      memberId: id("USLACKBOT"),
      name: "Slackbot",
      iconUrl: icon,
      iconEmoji: null,
    });
  });

  test("uses Slack's supplied icon rather than its fallback", () => {
    expect(
      author({
        user: "USLACKBOT",
        username: "slackbot",
        app_id: "A01",
        icons: {
          image_48: "https://example.com/48.png",
          image_72: "https://example.com/72.png",
        },
      })
    ).toMatchObject({
      appId: id("A01"),
      name: "Slackbot",
      iconUrl: "https://example.com/72.png",
    });
  });

  test("keeps a profile icon from a thread's root", () => {
    expect(
      author({
        user: "USLACKBOT",
        bot_id: "B01",
        root: {
          bot_profile: {
            id: "B01",
            icons: { image_72: "https://example.com/root.png" },
          },
        },
      })
    ).toMatchObject({
      name: "Slackbot",
      iconUrl: "https://example.com/root.png",
    });
  });

  test("does not identify another app by its username", () => {
    expect(
      author({ subtype: "bot_message", bot_id: "BOTHER", username: "slackbot" })
    ).toMatchObject({
      appId: id("BOTHER"),
      name: "slackbot",
      iconUrl: null,
    });
  });

  test("leaves ordinary people and unnamed apps alone", () => {
    expect(author({ user: "U01" })).toEqual({
      _tag: "Member",
      memberId: id("U01"),
    });
    expect(author({ bot_id: "BOTHER" })).toMatchObject({
      _tag: "App",
      name: "App",
      iconUrl: null,
    });
  });
});
