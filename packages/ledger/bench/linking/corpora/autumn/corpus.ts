import { readFileSync } from "node:fs";
import { Option } from "effect";
import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { Corpus, CorpusItem, CorpusSplit } from "../../corpus";
import { identities } from "../avazal/identities";
import { type SlackPlace, slackMessage } from "../slack-message";
import {
  contentHash,
  decodeLine,
  type ExportRow,
  isSlackTs,
  rootOf,
  withoutOrphans,
} from "./row";

const AUTUMN_ORG = "org_autumn";
const TEAM = "TAUT";
const HASH_SHOWN = 12;
const MS_PER_SECOND = 1000;
const SPLIT_BUFFER_SECONDS = 7 * 24 * 60 * 60;

const placeOf = (channel: string): SlackPlace => ({
  orgId: AUTUMN_ORG,
  team: TEAM,
  channelId: channel,
  channel,
});

const eventOf = (row: ExportRow) =>
  slackMessage(placeOf(row.channel), {
    author: row.author,
    key: `slack-${row.channel}-${row.ts}`,
    ts: row.ts,
    occurredAt: Math.round(Number(row.ts) * MS_PER_SECOND),
    text: row.text,
    ...(row.thread_ts === null ? {} : { threadTs: row.thread_ts }),
  });

interface Thread {
  readonly end: number;
  readonly key: string;
  readonly rows: readonly ExportRow[];
  readonly start: number;
}

const splitOf = (
  { start, end }: Thread,
  cut: number
): CorpusSplit | undefined => {
  if (start >= cut) {
    return "test";
  }
  return end < cut - SPLIT_BUFFER_SECONDS ? "dev" : undefined;
};

const rowsOf = (content: string) =>
  withoutOrphans(
    content
      .split("\n")
      .flatMap((line) => (line === "" ? [] : Option.toArray(decodeLine(line))))
      .filter(
        (row) =>
          isSlackTs(row.ts) &&
          (row.thread_ts === null || isSlackTs(row.thread_ts))
      )
  ).toSorted((a, b) => Number(a.ts) - Number(b.ts));

const threadsOf = (rows: readonly ExportRow[]): Thread[] =>
  [...Map.groupBy(rows, (row) => `${row.channel}-${rootOf(row)}`)].map(
    ([key, thread]) => ({
      key,
      rows: thread,
      start: Number(thread[0]?.ts),
      end: Number(thread.at(-1)?.ts),
    })
  );

export const corpusOf = (content: string): Corpus => {
  const threads = threadsOf(rowsOf(content));
  const starts = threads.map(({ start }) => start).toSorted((a, b) => a - b);
  const cut = starts[Math.floor(starts.length / 2)] ?? 0;
  const kept = threads.flatMap((thread) => {
    const split = splitOf(thread, cut);
    return split === undefined
      ? []
      : [{ thread, split, events: thread.rows.map(eventOf) }];
  });
  const events: FixtureEvent[] = kept
    .flatMap(({ thread, events: threadEvents }) =>
      threadEvents.map((event, at) => ({ event, ts: thread.rows[at]?.ts }))
    )
    .toSorted((a, b) => Number(a.ts) - Number(b.ts))
    .map(({ event }) => event);
  const workItems = kept.map(
    ({ thread, split, events: threadEvents }): CorpusItem => ({
      id: `autumn-thread-${thread.key}`,
      category: "thread",
      decoy: false,
      orgId: AUTUMN_ORG,
      split,
      events: threadEvents.map(({ input }) => input.idempotencyKey),
      subjects: threadEvents.map(({ input }) => input.subject),
    })
  );
  return {
    name: `autumn-${contentHash(content).slice(0, HASH_SHOWN)}`,
    events,
    links: [],
    shared: [],
    workItems,
    ...identities(AUTUMN_ORG, events),
  };
};

export const autumnCorpus = (path = process.env.AUTUMN_CORPUS_PATH) => {
  if (path === undefined || path === "") {
    throw new Error(
      "AUTUMN_CORPUS_PATH must point at the private messages.jsonl export"
    );
  }
  return corpusOf(readFileSync(path, "utf8"));
};
