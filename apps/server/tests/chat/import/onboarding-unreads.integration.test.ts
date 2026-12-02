import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import {
  type FakeConversationKind,
  SlackFake,
} from "@avazal/fakes/slack/slack-fake";
import { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";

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
const FAULTS = ["none", "read-lookups-fail"] as const;
const READS = ["all", "partial", "never"] as const;

const rich = (elements: readonly unknown[]) => [
  {
    type: "rich_text",
    elements: [{ type: "rich_text_section", elements }],
  },
];

const mentioning = (userId: string, rest: string) => ({
  text: `<@${userId}> ${rest}`,
  blocks: rich([
    { type: "user", user_id: userId },
    { type: "text", text: ` ${rest}` },
  ]),
});

const broadcast = (range: "channel" | "here") => ({
  text: `<!${range}> heads up`,
  blocks: rich([
    { type: "broadcast", range },
    { type: "text", text: " heads up" },
  ]),
});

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

interface Counts {
  mentions: number;
  unread: number;
}

const NOTHING: Counts = { unread: 0, mentions: 0 };

interface Planned {
  readonly expected: Counts;
  readonly id: string;
  readonly kind: FakeConversationKind;
  readonly members: readonly string[];
  readonly myThread: string | undefined;
  readonly oldest: string;
  readonly read: (typeof READS)[number];
  readonly threads: readonly string[];
}

interface Row extends Counts {
  readonly conversation: { readonly externalId: string; readonly id: string };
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
    let micros = 0;
    const nextTs = () => {
      if (random.chance(0.6) || micros >= 990) {
        clock += random.int(1, 600);
        micros = 0;
      }
      micros += random.int(1, 9);
      return `${clock}.${String(micros).padStart(6, "0")}`;
    };
    const content = () =>
      random.pick([
        { body: { text: "on it" }, mentionsMe: false },
        { body: mentioning(me, "can you look?"), mentionsMe: true },
        { body: mentioning(SLACK.bob, "yours"), mentionsMe: false },
        { body: broadcast("channel"), mentionsMe: true },
        { body: broadcast("here"), mentionsMe: true },
        { body: { text: "done" }, mentionsMe: false },
      ]);
    const authored = (author: string) =>
      author === bot ? { extra: { bot_id: `B0FZ${seed}` } } : {};
    const planned: Planned[] = [];
    for (let index = random.int(3, 8); index > 0; index -= 1) {
      const kind = random.pick(KINDS);
      const other = random.chance(0.4) ? bot : random.pick(people);
      const members =
        kind === "im"
          ? [me, other]
          : [me, ...people, ...(other === bot ? [bot] : [])];
      const id = `${PREFIX[kind]}0FZ${seed}X${index}`;
      yield* fake.addConversation({
        id,
        kind,
        members,
        ...(kind === "im" ? {} : { name: id.toLowerCase() }),
      });
      const roots: { ts: string; author: string; mentionsMe: boolean }[] = [];
      let myThread: string | undefined;
      const threads: string[] = [];
      for (let count = random.int(2, 10); count > 0; count -= 1) {
        const author = random.pick(members);
        const said = content();
        const root = yield* fake.post({
          channel: id,
          user: author,
          ...said.body,
          ts: nextTs(),
          ...authored(author),
        });
        roots.push({ ts: root.ts, author, mentionsMe: said.mentionsMe });
        if (random.chance(0.4)) {
          threads.push(root.ts);
          if (author === me) {
            myThread = root.ts;
          }
          for (let replies = random.int(1, 4); replies > 0; replies -= 1) {
            const replier = random.pick(members);
            yield* fake.reply({
              channel: id,
              user: replier,
              ...content().body,
              threadTs: root.ts,
              ts: nextTs(),
              ...authored(replier),
            });
          }
        }
      }
      const read = random.pick(READS);
      const readIndex = {
        all: roots.length - 1,
        partial: random.int(0, roots.length - 2),
        never: -1,
      }[read];
      const readTs = roots[readIndex]?.ts;
      if (readTs !== undefined) {
        yield* fake.setLastRead(id, me, readTs);
      }
      const unseen = roots
        .slice(readIndex + 1)
        .filter((root) => root.author !== me);
      const unread = unseen.length;
      const mentioned = unseen.filter((root) => root.mentionsMe).length;
      planned.push({
        id,
        kind,
        members,
        myThread,
        oldest: roots[0]?.ts ?? "",
        read,
        threads,
        expected: {
          unread,
          mentions: kind === "im" || kind === "mpim" ? unread : mentioned,
        },
      });
    }
    if (fault === "read-lookups-fail") {
      for (let count = 0; count < 200; count += 1) {
        yield* fake.failNext("conversations.info", 500);
      }
    }
    return { planned, fault, me, slug };
  });

it.live(ChatApiHarness, 900_000)("onboarding unread fuzz", (it) => {
  it.effect(
    "imported unreads match Slack, never exceed it while Slack is unreachable, and follow live activity",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const problems: unknown[] = [];
        for (let seed = FIRST_SEED; seed < FIRST_SEED + RUNS; seed += 1) {
          const { planned, fault, me, slug } = yield* scenario(seed);
          const connected = yield* connectSlack(slug);
          const { call, workspaceId } = connected;
          const sync = yield* ChatSync;
          const fetchReplies = (
            conversation: Planned,
            roots: readonly string[]
          ) =>
            Effect.forEach(
              roots,
              (rootId) =>
                sync.handle({
                  _tag: "ChatFetchReplies",
                  workspaceId,
                  conversationId: ExternalId.make(conversation.id),
                  rootId: ExternalId.make(rootId),
                }),
              { discard: true }
            );
          for (const conversation of planned) {
            yield* fetchReplies(conversation, conversation.threads);
          }
          const sidebar = () =>
            Effect.map(
              call(`/v1/chat/sidebar?workspaceId=${workspaceId}`),
              (response) => ({
                rows: new Map(
                  (response.body.rows as Row[]).map((row) => [
                    row.conversation.externalId,
                    row,
                  ])
                ),
                threads: response.body.threads as {
                  readonly mentions: number;
                  readonly withReplies: number;
                },
              })
            );
          const expectRows = (
            stage: string,
            expected: (conversation: Planned) => Counts,
            threads: number
          ) =>
            Effect.gen(function* () {
              const page = yield* sidebar();
              for (const conversation of planned) {
                const row = page.rows.get(conversation.id);
                const want = expected(conversation);
                if (
                  row?.unread !== want.unread ||
                  row.mentions !== want.mentions
                ) {
                  problems.push({
                    seed,
                    fault,
                    stage,
                    row: conversation.id,
                    kind: conversation.kind,
                    read: conversation.read,
                    want,
                    got: { unread: row?.unread, mentions: row?.mentions },
                  });
                }
              }
              if (
                page.threads.withReplies !== threads ||
                page.threads.mentions !== 0
              ) {
                problems.push({ seed, fault, stage, threads: page.threads });
              }
              return page;
            });
          yield* expectRows(
            "imported",
            (conversation) =>
              fault === "none" ? conversation.expected : NOTHING,
            0
          );
          yield* fake.clearFaults();
          for (const conversation of planned) {
            yield* connected.refresh(conversation.id);
          }
          yield* expectRows(
            "slack reachable",
            (conversation) => conversation.expected,
            0
          );
          const target = planned[seed % planned.length];
          if (target === undefined) {
            continue;
          }
          const other =
            target.members.find((member) => member !== me) ?? SLACK.alice;
          const now = Math.floor(Date.now() / 1000);
          const fresh = yield* fake.post({
            channel: target.id,
            user: other,
            ...mentioning(me, "new since connecting"),
            ts: `${now + 5}.000100`,
          });
          const threaded = planned.find(
            (conversation) => conversation.myThread !== undefined
          );
          if (threaded?.myThread !== undefined) {
            yield* fake.reply({
              channel: threaded.id,
              user:
                threaded.members.find((member) => member !== me) ?? SLACK.alice,
              text: "replied after connecting",
              threadTs: threaded.myThread,
              ts: `${now + 6}.000100`,
            });
            yield* fetchReplies(threaded, [threaded.myThread]);
          }
          yield* connected.refresh(target.id);
          const bumped = (conversation: Planned) =>
            conversation === target
              ? {
                  unread: conversation.expected.unread + 1,
                  mentions: conversation.expected.mentions + 1,
                }
              : conversation.expected;
          const live = yield* expectRows(
            "live message",
            bumped,
            threaded?.myThread === undefined ? 0 : 1
          );
          const targetId = live.rows.get(target.id)?.conversation.id;
          if (targetId === undefined) {
            problems.push({ seed, stage: "live message", missing: target.id });
            continue;
          }
          const read = yield* call(
            "/v1/realtime/read",
            json("POST", { conversationId: targetId, messageId: fresh.ts })
          );
          if (read.status !== 204) {
            problems.push({ seed, stage: "mark read", status: read.status });
          }
          const cleared = (conversation: Planned) =>
            conversation === target ? NOTHING : conversation.expected;
          const threads = threaded?.myThread === undefined ? 0 : 1;
          yield* expectRows("read in avazal", cleared, threads);
          yield* fake.setLastRead(target.id, me, target.oldest);
          yield* connected.refresh(target.id);
          yield* expectRows("stale slack position", cleared, threads);
        }
        expect(problems).toEqual([]);
      }).pipe(Effect.scoped)
  );
});

it.live(ChatApiHarness, 60_000)(
  "Slack cursor precision at onboarding",
  (it) => {
    it.effect(
      "keeps microsecond unread boundaries through refresh and mark read",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const slug = "onboardprecision";
          const me = "U0ONBOARDPRECISION";
          const channel = "C0ONBOARDPRECISION";
          yield* fake.addConversation({
            id: channel,
            kind: "public_channel",
            name: slug,
            members: [me, SLACK.alice],
          });
          const second = Math.floor(Date.now() / 1000) - 3600;
          const first = `${second}.123001`;
          const middle = `${second}.123002`;
          const last = `${second}.123099`;
          for (const ts of [first, middle, last]) {
            yield* fake.post({
              channel,
              user: SLACK.alice,
              ...mentioning(me, ts),
              ts,
            });
          }
          yield* fake.setLastRead(channel, me, first);

          const { call, workspaceId, conversationOf, refresh } =
            yield* connectSlack(slug);
          const unread = () =>
            Effect.map(
              call(`/v1/chat/sidebar?workspaceId=${workspaceId}`),
              ({ body }) => {
                const row = (body.rows as Row[]).find(
                  ({ conversation }) => conversation.externalId === channel
                );
                return { mentions: row?.mentions, unread: row?.unread };
              }
            );
          expect(yield* unread()).toEqual({ mentions: 2, unread: 2 });
          yield* fake.setLastRead(channel, me, middle);
          yield* refresh(channel);
          expect(yield* unread()).toEqual({ mentions: 1, unread: 1 });
          yield* fake.setLastRead(channel, me, first);
          yield* refresh(channel);
          expect(yield* unread()).toEqual({ mentions: 1, unread: 1 });
          const response = yield* call(
            "/v1/realtime/read",
            json("POST", {
              conversationId: conversationOf(channel),
              messageId: last,
            })
          );
          expect(response.status).toBe(204);
          expect(yield* unread()).toEqual(NOTHING);
          yield* fake.setLastRead(channel, me, middle);
          yield* refresh(channel);
          expect(yield* unread()).toEqual(NOTHING);
        }).pipe(Effect.scoped)
    );
  }
);

it.live(ChatApiHarness, 60_000)("Slack reconcile page boundary", (it) => {
  it.effect(
    "does not delete older messages sharing the newest page's timestamp",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const slug = "onboardpagecut";
        const me = "U0ONBOARDPAGECUT";
        const channel = "C0ONBOARDPAGECUT";
        yield* fake.addConversation({
          id: channel,
          kind: "public_channel",
          name: slug,
          members: [me, SLACK.alice],
        });
        const second = Math.floor(Date.now() / 1000) - 3600;
        const timestamp = (micros: number) =>
          `${second}.${String(micros).padStart(6, "0")}`;
        const post = (micros: number) =>
          fake.post({
            channel,
            user: SLACK.alice,
            text: `message ${micros}`,
            ts: timestamp(micros),
          });
        yield* post(1);
        const { conversationOf, refresh } = yield* connectSlack(slug);
        for (let micros = 2; micros <= 101; micros += 1) {
          yield* post(micros);
        }
        yield* refresh(channel);
        const rows = yield* Effect.promise(() =>
          db
            .select({ deletedAt: chatMessage.deletedAt })
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, conversationOf(channel)),
                eq(chatMessage.externalId, timestamp(1))
              )
            )
        );
        expect(rows).toEqual([{ deletedAt: null }]);
      }).pipe(Effect.scoped)
  );
});
