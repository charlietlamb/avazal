import { expect } from "bun:test";
import {
  type FakeConversationKind,
  SlackFake,
} from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK } from "../chat-write-harness";

const RUNS = Number(process.env.ONBOARDING_FUZZ_RUNS ?? 3);
const FIRST_SEED = Number(process.env.ONBOARDING_FUZZ_SEED ?? 1);
const KINDS: readonly FakeConversationKind[] = [
  "public_channel",
  "private_channel",
  "im",
  "mpim",
];
const PREFIX: Record<FakeConversationKind, string> = {
  public_channel: "C",
  private_channel: "G",
  im: "D",
  mpim: "C",
};
const mentioning = (userId: string, rest: string) => ({
  text: `<@${userId}> ${rest}`,
  blocks: [
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "user", user_id: userId },
            { type: "text", text: ` ${rest}` },
          ],
        },
      ],
    },
  ],
});

const FAULTS = ["none", "read-lookups-fail"] as const;

const randomOf = (seed: number) => {
  const modulus = 2_147_483_647;
  let state = (seed * 16_807) % modulus;
  const next = () => {
    state = (state * 48_271) % modulus;
    return state / modulus;
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  const pick = <A>(values: readonly A[]) =>
    values[int(0, values.length - 1)] as A;
  return { chance: (odds: number) => next() < odds, int, pick };
};

interface Row {
  readonly conversation: { readonly externalId: string };
  readonly mentions: number;
  readonly unread: number;
}

const scenario = (seed: number) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const random = randomOf(seed);
    const slug = `onboardfuzz${seed}`;
    const me = `U0${slug.toUpperCase()}`;
    const bot = `U0FZBOT${seed}`;
    const fault = random.pick(FAULTS);
    yield* fake.addUser({
      id: bot,
      name: `bot${seed}`,
      realName: "Bot",
      isBot: true,
    });
    const people = [SLACK.alice, SLACK.bob];
    let clock = Math.floor(Date.now() / 1000) - 30 * 86_400;
    const nextTs = () => {
      clock += random.int(1, 600);
      return `${clock}.000${random.int(100, 999)}`;
    };
    const text = () =>
      random.pick([
        { text: "on it" },
        mentioning(me, "can you look?"),
        { text: "<!channel> heads up" },
        { text: "<!here> standup" },
        { text: "done" },
      ]);
    const conversations = Array.from(
      { length: random.int(3, 8) },
      (_, index) => {
        const kind = random.pick(KINDS);
        const other = random.chance(0.4) ? bot : random.pick(people);
        return {
          id: `${PREFIX[kind]}0FZ${seed}X${index}`,
          kind,
          members:
            kind === "im"
              ? [me, other]
              : [me, ...people, ...(other === bot ? [bot] : [])],
        };
      }
    );
    for (const conversation of conversations) {
      yield* fake.addConversation({
        ...conversation,
        ...(conversation.kind === "im"
          ? {}
          : { name: conversation.id.toLowerCase() }),
      });
      let latest = "";
      for (let count = random.int(2, 10); count > 0; count -= 1) {
        const author = random.pick(conversation.members);
        const root = yield* fake.post({
          channel: conversation.id,
          user: author,
          ...text(),
          ts: nextTs(),
          ...(author === bot ? { extra: { bot_id: `B0FZ${seed}` } } : {}),
        });
        latest = root.ts;
        if (random.chance(0.4)) {
          for (let replies = random.int(1, 4); replies > 0; replies -= 1) {
            const replier = random.pick(conversation.members);
            yield* fake.reply({
              channel: conversation.id,
              user: replier,
              ...text(),
              threadTs: root.ts,
              ts: nextTs(),
              ...(replier === bot ? { extra: { bot_id: `B0FZ${seed}` } } : {}),
            });
          }
        }
      }
      yield* fake.setLastRead(conversation.id, me, latest);
    }
    if (fault === "read-lookups-fail") {
      for (let count = 0; count < 200; count += 1) {
        yield* fake.failNext("conversations.info", 500);
      }
    }
    return { conversations, fault, me, slug };
  });

it.live(ChatApiHarness, 600_000)("onboarding unread fuzz", (it) => {
  it.effect(
    "a workspace read in Slack imports with nothing unread, and new messages still count",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const problems: unknown[] = [];
        for (let seed = FIRST_SEED; seed < FIRST_SEED + RUNS; seed += 1) {
          const { conversations, fault, me, slug } = yield* scenario(seed);
          const connected = yield* connectSlack(slug);
          yield* fake.clearFaults();
          const { call, workspaceId } = connected;
          const sidebar = yield* call(
            `/v1/chat/sidebar?workspaceId=${workspaceId}`
          );
          const ours = new Set(
            conversations.map((conversation) => conversation.id)
          );
          for (const row of sidebar.body.rows as Row[]) {
            if (
              ours.has(row.conversation.externalId) &&
              (row.unread > 0 || row.mentions > 0)
            ) {
              problems.push({
                seed,
                fault,
                stage: "imported",
                row: row.conversation.externalId,
                unread: row.unread,
                mentions: row.mentions,
              });
            }
          }
          const threads = sidebar.body.threads;
          if (threads.withReplies > 0 || threads.mentions > 0) {
            problems.push({ seed, fault, stage: "imported", threads });
          }
          const target = conversations[seed % conversations.length];
          if (target !== undefined) {
            yield* fake.post({
              channel: target.id,
              user:
                target.members.find((member) => member !== me) ?? SLACK.alice,
              ...mentioning(me, "new since connecting"),
              ts: `${Math.floor(Date.now() / 1000) + 5}.000100`,
            });
            yield* connected.refresh(target.id);
            const after = yield* call(
              `/v1/chat/sidebar?workspaceId=${workspaceId}`
            );
            const row = (after.body.rows as Row[]).find(
              (candidate) => candidate.conversation.externalId === target.id
            );
            if (row === undefined || row.unread < 1 || row.mentions < 1) {
              problems.push({
                seed,
                fault,
                stage: "after connect",
                row: target.id,
                unread: row?.unread,
                mentions: row?.mentions,
              });
            }
          }
        }
        expect(problems).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
