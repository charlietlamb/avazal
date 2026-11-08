import type { ChatJob } from "@avazal/chat/domain/jobs";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { Clock, Effect } from "effect";
import { ChatSync } from "../../src/services/chat-sync";
import { takeJobs } from "../harness";

const { alice, bob } = DEFAULT_WORKSPACE;

export const CANARY = "zebracanary";
export const BURST_CYCLE = 10;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const WORD_LENGTH = 4;

const lettersOf = (index: number) =>
  Array.from(
    { length: WORD_LENGTH },
    (_, place) =>
      LETTERS[Math.floor(index / LETTERS.length ** place) % LETTERS.length]
  ).join("");

export const wordOf = (label: string, index: number) =>
  `${CANARY}${label}${lettersOf(index)}`;

export const addChannel = (id: string, name: string) =>
  Effect.flatMap(SlackFake, (fake) =>
    fake.addConversation({
      id,
      kind: "public_channel",
      name,
      members: [alice, bob],
    })
  );

export interface BurstCycle {
  readonly edited: { readonly ts: string; readonly word: string };
  readonly envelopes: readonly Envelope[];
  readonly linked: string;
  readonly plain: { readonly ts: string; readonly word: string };
  readonly removed: string;
  readonly replies: readonly string[];
  readonly root: string;
}

const linkBlocks = (word: string, url: string) => [
  {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [
          { type: "text", text: `${word} see ` },
          { type: "link", url },
        ],
      },
    ],
  },
];

export const burstCycle = (channel: string, cycle: number) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const word = (slot: number) => wordOf("m", cycle * BURST_CYCLE + slot);
    const post = (slot: number, user: string, threadTs?: string) =>
      fake.post({
        channel,
        user,
        text: `${word(slot)} burst message`,
        ...(threadTs === undefined ? {} : { threadTs }),
      });
    const root = yield* post(0, bob);
    const edited = yield* post(1, alice);
    const linkUrl = `https://${word(2)}.example.test/doc`;
    const linked = yield* fake.post({
      channel,
      user: bob,
      text: `${word(2)} see <${linkUrl}>`,
      blocks: linkBlocks(word(2), linkUrl),
    });
    const firstReply = yield* post(3, alice, root.ts);
    const removed = yield* post(4, bob);
    const editedWord = wordOf("e", cycle);
    const edit = yield* fake.edit({
      channel,
      ts: edited.ts,
      text: `${editedWord} after the edit`,
    });
    const reaction = yield* fake.react({
      channel,
      ts: root.ts,
      name: "eyes",
      user: alice,
    });
    const secondReply = yield* post(7, bob, root.ts);
    const plain = yield* post(8, alice);
    const removal = yield* fake.remove(channel, removed.ts);
    return {
      root: root.ts,
      edited: { ts: edited.ts, word: editedWord },
      linked: linked.ts,
      removed: removed.ts,
      plain: { ts: plain.ts, word: word(8) },
      replies: [firstReply.ts, secondReply.ts],
      envelopes: [
        root.envelope,
        edited.envelope,
        linked.envelope,
        firstReply.envelope,
        removed.envelope,
        edit,
        reaction,
        secondReply.envelope,
        plain.envelope,
        removal,
      ],
    } satisfies BurstCycle;
  });

export const seedHistory = (channel: string, size: number) =>
  Effect.flatMap(SlackFake, (fake) =>
    Effect.forEach(
      Array.from({ length: size }, (_, index) => index),
      (index) =>
        Effect.map(
          fake.post({
            channel,
            user: index % 2 === 0 ? alice : bob,
            text: `${wordOf("h", index)} history line`,
          }),
          (posted) => posted.ts
        )
    )
  );

interface Drained {
  readonly handleMillis: readonly number[];
  readonly ingestedAt: ReadonlyMap<string, number>;
  readonly ran: ReadonlyMap<ChatJob["_tag"], number>;
}

export const drainTimed = Effect.gen(function* () {
  const sync = yield* ChatSync;
  const handleMillis: number[] = [];
  const ingestedAt = new Map<string, number>();
  const ran = new Map<ChatJob["_tag"], number>();
  let jobs = yield* takeJobs;
  while (jobs.length > 0) {
    for (const job of jobs) {
      const started = yield* Clock.currentTimeMillis;
      yield* sync.handle(job);
      const finished = yield* Clock.currentTimeMillis;
      handleMillis.push(finished - started);
      ran.set(job._tag, (ran.get(job._tag) ?? 0) + 1);
      if (job._tag === "ChatIngest") {
        ingestedAt.set(job.deliveryId, finished);
      }
    }
    jobs = yield* takeJobs;
  }
  return { handleMillis, ingestedAt, ran } satisfies Drained;
});

export const percentile = (values: readonly number[], fraction: number) => {
  const sorted = values.toSorted((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(fraction * sorted.length) - 1)
  );
  return sorted[index] ?? 0;
};

export const perSecond = (count: number, millis: number) =>
  Math.round((count / Math.max(millis, 1)) * 1000);
