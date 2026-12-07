import { describe, expect, test } from "bun:test";
import { editOf } from "../../src/sources/slack/mapping/edit-mapping";
import { postOf } from "../../src/sources/slack/mapping/message-mapping";

const channel = { id: "C1", name: "support", topic: "", teamId: "T1" };
const people = {
  UBOT: { name: "Linear", bot: true },
  UMAYA: { name: "Maya" },
};

const actorOf = (message: Parameters<typeof postOf>[1]) =>
  postOf(channel, message, people).event.actor;

describe("slack actor", () => {
  test("an app's bot user posting with a bot token is a bot", () => {
    expect(
      actorOf({ ts: "1.1", user: "UBOT", bot_id: "B9", text: "<@UC> ?" })
    ).toBe("slack:bot:T1:B9");
  });

  test("a bot user with no bot id is still a bot", () => {
    expect(actorOf({ ts: "1.2", user: "UBOT", text: "hi" })).toBe(
      "slack:bot:T1:UBOT"
    );
  });

  test("a person posting through an app with their user token stays a person", () => {
    expect(
      actorOf({
        ts: "1.3",
        user: "UMAYA",
        bot_id: "B7",
        app_id: "A7",
        text: "<@UC> can you look?",
      })
    ).toBe("slack:user:T1:UMAYA");
  });

  test("a legacy bot message with no user is a bot", () => {
    expect(
      actorOf({ ts: "1.4", bot_id: "B1", subtype: "bot_message", text: "x" })
    ).toBe("slack:bot:T1:B1");
  });

  test("a bot message with no known person is named from its bot profile", () => {
    const { data } = postOf(channel, {
      ts: "1.6",
      bot_id: "B2",
      subtype: "bot_message",
      bot_profile: { name: "Sentry", icons: { image_72: "https://img/s.png" } },
      text: "x",
    }).event;
    expect(data).toMatchObject({
      actorName: "Sentry",
      actorImage: "https://img/s.png",
    });
  });

  test("an edit by a bot user is a bot's edit", () => {
    const edit = editOf(
      channel,
      {
        ts: "1.5",
        user: "UBOT",
        bot_id: "B9",
        text: "new",
        edited: { user: "UBOT", ts: "2.0" },
      },
      { ts: "1.5", user: "UBOT", bot_id: "B9", text: "old" },
      people
    );
    expect(edit?.event.actor).toBe("slack:bot:T1:B9");
  });
});
