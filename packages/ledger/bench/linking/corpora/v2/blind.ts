import { mkdirSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { v2Corpus } from "./corpus";
import { hashRank } from "./github";
import { V2_SPLITS } from "./spec";

const { split, sample } = Schema.decodeUnknownSync(
  Schema.Struct({
    split: Schema.Literal(...V2_SPLITS),
    sample: Schema.NumberFromString.pipe(Schema.between(0, 1)),
  })
)({ split: process.argv[2], sample: process.argv[3] ?? "1" });

const DAY_MS = 86_400_000;
const LAST_SEGMENT = /[^/]+$/u;
const TEXT_LIMIT = 400;
const CONTEXT =
  /^(slack\.message\.|linear\.issue\.created$|github\.pull_request\.(opened|merged|closed)$)/u;
const LABELLED = new Set(["ticket", "chat-id", "chat-free"]);

const { corpus, labels } = v2Corpus(split);
const byKey = new Map(
  corpus.events.map(({ input }) => [input.idempotencyKey, input])
);
const inSample = (focal: string) =>
  Number.parseInt(hashRank(`blind:${focal}`).slice(0, 4), 16) / 0x1_00_00 <
  sample;
const focals = labels
  .filter(
    ({ stratum, source, focal }) =>
      LABELLED.has(stratum) && source === "generator" && inSample(focal)
  )
  .flatMap(({ focal }) => byKey.get(focal) ?? [])
  .toSorted((a, b) => a.occurredAt.localeCompare(b.occurredAt));

const groups: (typeof focals)[] = [];
for (const focal of focals) {
  const last = groups.at(-1);
  const previous = last?.at(-1);
  if (
    last &&
    previous &&
    Date.parse(focal.occurredAt) - Date.parse(previous.occurredAt) < DAY_MS
  ) {
    last.push(focal);
  } else {
    groups.push([focal]);
  }
}

const str = (value: unknown) => (typeof value === "string" ? value : undefined);
const view = (input: (typeof focals)[number]) => {
  const channel = str(input.data?.channelId);
  const threadTs = str(input.data?.threadTs);
  return {
    id: input.idempotencyKey,
    at: input.occurredAt,
    subject: input.subject,
    type: input.type,
    author: input.actor?.split(":").at(-1),
    ...(channel ? { channel: str(input.data?.channel) } : {}),
    ...(threadTs
      ? { replyTo: input.subject.replace(LAST_SEGMENT, threadTs) }
      : {}),
    title: input.title,
    ...(input.text ? { text: input.text.slice(0, TEXT_LIMIT) } : {}),
  };
};

const dir = new URL(
  `.work/${split}/blind${sample < 1 ? `-${Math.round(sample * 100)}` : ""}/`,
  import.meta.url
);
mkdirSync(dir, { recursive: true });
groups.forEach((group, index) => {
  const from = Date.parse(group[0]?.occurredAt ?? "") - DAY_MS;
  const to = Date.parse(group.at(-1)?.occurredAt ?? "");
  const events = corpus.events
    .map(({ input }) => input)
    .filter(({ type, occurredAt }) => {
      const time = Date.parse(occurredAt);
      return CONTEXT.test(type) && time >= from && time <= to;
    })
    .map(view);
  writeFileSync(
    new URL(`group-${index}.json`, dir),
    `${JSON.stringify({ split, focals: group.map(({ idempotencyKey }) => idempotencyKey), events }, null, 1)}\n`
  );
});
process.stdout.write(
  `${focals.length} focals in ${groups.length} groups under ${dir.pathname}\n`
);
