import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { FAKE_BOT_USER } from "../../src/slack/workspace/bot-events";
import { call, run } from "./support";

const APP = "A0AVAZAL";
const GENERAL = "C0GENERAL";
const BOT_DM = "D0ALICEBOT";
const POSTING = ["chat:write", "chat:write.public"];
const metadata = JSON.stringify({
  event_type: "avazal_identity",
  event_payload: { identity_id: "agid_claude" },
});

const persona = {
  channel: GENERAL,
  text: "on it",
  username: "Claude",
  icon_url: "https://cdn.test/c.png",
  metadata,
};

const withBot = (scopes?: readonly string[]) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.addUser({
      id: FAKE_BOT_USER,
      name: "avazal",
      realName: "Avazal",
      isBot: true,
    });
    yield* fake.join({ channel: GENERAL, user: FAKE_BOT_USER });
    yield* fake.addConversation({
      id: BOT_DM,
      kind: "im",
      members: ["U0ALICE", FAKE_BOT_USER],
    });
    return {
      bot: yield* fake.grantBotToken(APP, FAKE_BOT_USER, scopes),
      alice: yield* fake.grantToken("U0ALICE", ["channels:history"]),
    };
  });

const botEnvelopes = Effect.map(
  Effect.flatMap(SlackFake, (fake) => fake.emitted()),
  (envelopes) =>
    envelopes.filter((envelope) =>
      envelope.authorizations.some((auth) => auth.is_bot)
    )
);

describe("SlackFake identities", () => {
  test("a bot without chat:write.customize cannot set a persona", () =>
    run(
      Effect.gen(function* () {
        const { bot } = yield* withBot(POSTING);
        const posted = yield* call("chat.postMessage", persona, bot);
        expect(posted.body).toEqual({ ok: false, error: "missing_scope" });
        const plain = yield* call(
          "chat.postMessage",
          { channel: GENERAL, text: "on it", metadata },
          bot
        );
        expect(plain.body.ok).toBe(true);
      })
    ));

  test("a persona post keeps its name, icon and metadata in history", () =>
    run(
      Effect.gen(function* () {
        const { bot, alice } = yield* withBot();
        const posted = yield* call("chat.postMessage", persona, bot);
        const history = yield* call(
          "conversations.history",
          { channel: GENERAL },
          alice
        );
        const message = history.body.messages.find(
          (found: { ts: string }) => found.ts === posted.body.ts
        );
        expect(message).toMatchObject({
          username: "Claude",
          icons: { image_48: "https://cdn.test/c.png" },
          app_id: APP,
          metadata: JSON.parse(metadata),
        });
      })
    ));

  test("auth.test reports the token's scopes in x-oauth-scopes", () =>
    run(
      Effect.gen(function* () {
        const { bot } = yield* withBot(POSTING);
        const who = yield* call("auth.test", {}, bot);
        expect(who.scopes).toBe("chat:write,chat:write.public");
        expect(who.body.user_id).toBe(FAKE_BOT_USER);
      })
    ));

  test("mentioning the bot in a channel it is in sends app_mention to the bot", () =>
    run(
      Effect.gen(function* () {
        const { alice } = yield* withBot();
        const posted = yield* call(
          "chat.postMessage",
          { channel: GENERAL, text: `<@${FAKE_BOT_USER}> claude fix it` },
          alice
        );
        const [mention] = yield* botEnvelopes;
        expect(mention?.event).toMatchObject({
          type: "app_mention",
          channel: GENERAL,
          ts: posted.body.ts,
          user: "U0ALICE",
        });
        expect(mention?.authorizations).toEqual([
          expect.objectContaining({ user_id: FAKE_BOT_USER, is_bot: true }),
        ]);
      })
    ));

  test("a plain channel message sends nothing to the bot", () =>
    run(
      Effect.gen(function* () {
        const { alice } = yield* withBot();
        yield* call(
          "chat.postMessage",
          { channel: GENERAL, text: "claude: fix it" },
          alice
        );
        expect(yield* botEnvelopes).toEqual([]);
      })
    ));

  test("a DM to the app reaches the bot as message.im", () =>
    run(
      Effect.gen(function* () {
        const { alice } = yield* withBot();
        yield* call(
          "chat.postMessage",
          { channel: BOT_DM, text: "codex: review" },
          alice
        );
        const [dm] = yield* botEnvelopes;
        expect(dm?.event).toMatchObject({
          type: "message",
          channel: BOT_DM,
          channel_type: "im",
          text: "codex: review",
        });
      })
    ));

  test("the bot's own posts never wake it", () =>
    run(
      Effect.gen(function* () {
        const { bot } = yield* withBot();
        yield* call(
          "chat.postMessage",
          { channel: BOT_DM, text: `<@${FAKE_BOT_USER}> hi` },
          bot
        );
        expect(yield* botEnvelopes).toEqual([]);
      })
    ));

  test("an ephemeral goes only to a member of the channel", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { bot } = yield* withBot();
        const sent = yield* call(
          "chat.postEphemeral",
          { channel: GENERAL, user: "U0ALICE", text: "Who do you want?" },
          bot
        );
        expect(sent.body.ok).toBe(true);
        yield* fake.addUser({
          id: "U0OUTSIDER",
          name: "outsider",
          realName: "Outsider",
        });
        const refused = yield* call(
          "chat.postEphemeral",
          { channel: GENERAL, user: "U0OUTSIDER", text: "hi" },
          bot
        );
        expect(refused.body).toEqual({
          ok: false,
          error: "user_not_in_channel",
        });
      })
    ));
});
