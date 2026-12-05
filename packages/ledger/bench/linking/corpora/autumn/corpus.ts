import { readFileSync } from "node:fs";
import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { Corpus, CorpusItem } from "../../corpus";
import { identities } from "../avazal/identities";
import { type SlackPlace, slackMessage } from "../slack-message";
import { contentHash, decodeLine, type ExportRow, rootOf } from "./row";

const AUTUMN_ORG = "org_autumn";
const TEAM = "TAUT";
const HASH_SHOWN = 12;

const placeOf = (channel: string): SlackPlace => ({
  orgId: AUTUMN_ORG,
  team: TEAM,
  channelId: channel,
  channel,
});

const eventOf = (row: ExportRow) =>
  slackMessage(placeOf(row.channel), {
    author: row.author,
    ts: row.ts,
    occurredAt: Math.round(Number(row.ts) * 1000),
    text: row.text,
    ...(row.thread_ts === null ? {} : { threadTs: row.thread_ts }),
  });

interface Entry {
  readonly event: FixtureEvent;
  readonly row: ExportRow;
}

const itemOf = (
  key: string,
  entries: readonly Entry[],
  cut: number
): CorpusItem => ({
  id: `autumn-thread-${key}`,
  category: "thread",
  decoy: false,
  orgId: AUTUMN_ORG,
  split: Number(entries[0]?.row.ts) < cut ? "dev" : "test",
  events: entries.map(({ event }) => event.input.idempotencyKey),
  subjects: entries.map(({ event }) => event.input.subject),
});

export const corpusOf = (content: string): Corpus => {
  const entries = content
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => decodeLine(line))
    .toSorted((a, b) => Number(a.ts) - Number(b.ts))
    .map((row): Entry => ({ row, event: eventOf(row) }));
  const threads = Map.groupBy(
    entries,
    ({ row }) => `${row.channel}/${rootOf(row)}`
  );
  const starts = [...threads.values()]
    .map((thread) => Number(thread[0]?.row.ts))
    .toSorted((a, b) => a - b);
  const cut = starts[Math.floor(starts.length / 2)] ?? 0;
  const events = entries.map(({ event }) => event);
  return {
    name: `autumn-${contentHash(content).slice(0, HASH_SHOWN)}`,
    events,
    links: [],
    shared: [],
    workItems: [...threads].map(([key, thread]) => itemOf(key, thread, cut)),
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
