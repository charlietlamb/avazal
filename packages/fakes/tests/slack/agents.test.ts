import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { makeSlackFake, SlackFake } from "../../src/slack/slack-fake";
import { call, run } from "./support";

const AGENT = "U0AGENT";
const GENERAL = "C0GENERAL";

const mentionBlocks = (userId: string, text: string) =>
  JSON.stringify([
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "user", user_id: userId },
            { type: "text", text },
          ],
        },
      ],
    },
  ]);

const withAgent = (inChannel: boolean) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.addAgent({ id: AGENT, name: "agent", reply: "pong" });
    if (inChannel) {
      yield* fake.join({ channel: GENERAL, user: AGENT });
    }
    return yield* fake.grantToken("U0ALICE");
  });

const agentReplies = (thread: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const conversation = yield* fake.conversation(GENERAL);
    return (conversation?.replies.get(thread) ?? [])
      .filter((message) => message.user === AGENT)
      .map((message) => message.text);
  });

describe("SlackFake agents", () => {
  test("a real user mention entity reaches an agent in the channel and it replies in the thread", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(true);
        const posted = yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            text: `<@${AGENT}> ping`,
            blocks: mentionBlocks(AGENT, " ping"),
          },
          token
        );

        expect(yield* fake.appMentions()).toEqual([
          {
            agent: AGENT,
            channel: GENERAL,
            ts: posted.body.ts,
            threadTs: posted.body.ts,
            user: "U0ALICE",
          },
        ]);
        expect(yield* agentReplies(posted.body.ts)).toEqual(["pong"]);
        const conversation = yield* fake.conversation(GENERAL);
        const [reply] = conversation?.replies.get(posted.body.ts) ?? [];
        expect(reply?.bot_profile).toMatchObject({ name: "agent" });
      })
    ));

  test("a mention inside a thread is answered in that thread", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(true);
        const reply = yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            thread_ts: "0.000003",
            text: `<@${AGENT}> ping`,
            blocks: mentionBlocks(AGENT, " ping"),
          },
          token
        );

        expect((yield* fake.appMentions()).map((m) => m.threadTs)).toEqual([
          "0.000003",
        ]);
        expect(reply.body.ts).not.toBe("0.000003");
        expect(yield* agentReplies("0.000003")).toEqual(["pong"]);
      })
    ));

  test("a mention written only as text markup counts, plain @name text does not", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(true);
        yield* call(
          "chat.postMessage",
          { channel: GENERAL, text: "@agent ping" },
          token
        );
        expect(yield* fake.appMentions()).toEqual([]);
        yield* call(
          "chat.postMessage",
          { channel: GENERAL, text: `<@${AGENT}> ping` },
          token
        );
        expect((yield* fake.appMentions()).length).toBe(1);
      })
    ));

  test("blocks without a user element are not a mention even if the text has markup", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(true);
        yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            text: `<@${AGENT}> ping`,
            blocks: JSON.stringify([
              {
                type: "rich_text",
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [{ type: "text", text: "@agent ping" }],
                  },
                ],
              },
            ]),
          },
          token
        );
        expect(yield* fake.appMentions()).toEqual([]);
      })
    ));

  test("an agent outside the channel is never told and never replies, until it is invited", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(false);
        const missed = yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            text: `<@${AGENT}> ping`,
            blocks: mentionBlocks(AGENT, " ping"),
          },
          token
        );
        expect(missed.body.ok).toBe(true);
        expect(yield* fake.appMentions()).toEqual([]);
        expect(yield* agentReplies(missed.body.ts)).toEqual([]);

        const invited = yield* call(
          "conversations.invite",
          { channel: GENERAL, users: AGENT },
          token
        );
        expect(invited.body.ok).toBe(true);
        expect(yield* agentReplies(missed.body.ts)).toEqual([]);
        const again = yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            text: `<@${AGENT}> ping`,
            blocks: mentionBlocks(AGENT, " ping"),
          },
          token
        );
        expect(yield* agentReplies(again.body.ts)).toEqual(["pong"]);
      })
    ));

  test("an agent never answers its own messages", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* withAgent(true);
        const own = yield* fake.grantToken(AGENT);
        yield* call(
          "chat.postMessage",
          {
            channel: GENERAL,
            text: `<@${AGENT}> talking to myself`,
            blocks: mentionBlocks(AGENT, " talking to myself"),
          },
          own
        );
        expect(yield* fake.appMentions()).toEqual([]);
      })
    ));

  test("an agent that ignores apps skips posts made through an app token but answers the same mention from the person's session", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addAgent({
          id: AGENT,
          name: "agent",
          reply: "pong",
          ignoresApps: true,
        });
        yield* fake.join({ channel: GENERAL, user: AGENT });
        const viaApp = yield* fake.grantBotToken("A0AVAZAL", "U0ALICE");
        const session = yield* fake.grantToken("U0ALICE");
        const params = {
          channel: GENERAL,
          text: `<@${AGENT}> ping`,
          blocks: mentionBlocks(AGENT, " ping"),
        };

        const tagged = yield* call("chat.postMessage", params, viaApp);
        expect(tagged.body.message.app_id).toBe("A0AVAZAL");
        expect(yield* fake.appMentions()).toEqual([]);

        const plain = yield* call("chat.postMessage", params, session);
        expect(plain.body.message.app_id).toBeUndefined();
        expect((yield* fake.appMentions()).map((m) => m.ts)).toEqual([
          plain.body.ts,
        ]);
      })
    ));

  test("a repeated client_msg_id posts once and returns the first message", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* withAgent(true);
        const params = {
          channel: GENERAL,
          text: `<@${AGENT}> ping`,
          blocks: mentionBlocks(AGENT, " ping"),
          client_msg_id: "pending-1",
        };
        const first = yield* call("chat.postMessage", params, token);
        const again = yield* call("chat.postMessage", params, token);
        const conversation = yield* fake.conversation(GENERAL);

        expect(again.body.ts).toBe(first.body.ts);
        expect(first.body.message.client_msg_id).toBe("pending-1");
        expect(
          conversation?.messages.filter(
            (message) => message.client_msg_id === "pending-1"
          ).length
        ).toBe(1);
        expect((yield* fake.appMentions()).length).toBe(1);
      })
    ));
  test("a fake can opt out of client_msg_id deduplication", () =>
    Effect.runPromise(
      Effect.gen(function* () {
        const fake = yield* makeSlackFake({ deduplicatePosts: false });
        const token = yield* fake.grantToken("U0ALICE");
        const params = {
          channel: GENERAL,
          text: "Repeated message",
          client_msg_id: "pending-1",
        };
        const post = call("chat.postMessage", params, token).pipe(
          Effect.provideService(SlackFake, fake)
        );
        const first = yield* post;
        const second = yield* post;
        const conversation = yield* fake.conversation(GENERAL);
        expect(first.body.ok).toBe(true);
        expect(second.body.ok).toBe(true);
        expect(second.body.ts).not.toBe(first.body.ts);
        expect(
          conversation?.messages
            .filter(({ client_msg_id }) => client_msg_id === "pending-1")
            .map(({ ts }) => ts)
        ).toEqual([first.body.ts, second.body.ts]);
      }).pipe(Effect.scoped)
    ));
});
