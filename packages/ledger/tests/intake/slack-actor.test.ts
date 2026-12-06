import { describe, expect, test } from "bun:test";
import {
  editOf,
  postOf,
} from "../../src/sources/slack/mapping/message-mapping";

const channel = { id: "C1", name: "support", topic: "", teamId: "T1" };
const people = {
  UBOT: { name: "Linear", bot: true },
  UMAYA: { name: "Maya", bot: false },
};

const actorOf = (message: Parameters<typeof postOf>[1]) =>
  postOf(channel, message, people).event.actor;

const textBy = (message: Parameters<typeof postOf>[1]) =>
  postOf(channel, message, people).event.data.provenance.text;

const viaApp = { bot_id: "B7", app_id: "A7", text: "<@UC> can you look?" };

describe("slack text provenance", () => {
  test("a confirmed person posting through an app's user token writes their own text", () => {
    expect(textBy({ ts: "2.1", user: "UMAYA", ...viaApp })).toBe("human");
  });

  test("an app post by an author Slack never confirmed stays app-written", () => {
    expect(textBy({ ts: "2.2", user: "UNKNOWN", ...viaApp })).toBe("agent");
  });

  test("a bot user's post is app-written", () => {
    expect(textBy({ ts: "2.3", user: "UBOT", ...viaApp })).toBe("agent");
  });

  test("a person typing in Slack writes their own text", () => {
    expect(textBy({ ts: "2.4", user: "UNKNOWN", text: "hi" })).toBe("human");
  });
});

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
