import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { asOfStreams } from "./blind-packets";
import { v2Corpus } from "./corpus";
import { hashRank } from "./github";
import type { Label } from "./label";
import { V2_SPLITS } from "./spec";

const { split, kind, sample, streams } = Schema.decodeUnknownSync(
  Schema.Struct({
    split: Schema.Literal(...V2_SPLITS),
    kind: Schema.Literal("chat", "pr"),
    sample: Schema.NumberFromString.pipe(Schema.between(0, 1)),
    streams: Schema.NumberFromString.pipe(Schema.int(), Schema.positive()),
  })
)({
  split: process.argv[2],
  kind: process.argv[3] ?? "chat",
  sample: process.argv[4] ?? "1",
  streams: process.argv[5] ?? "1",
});

const LABELLED = new Set(["ticket", "chat-id", "chat-free"]);
const PR_OPENED = /^pr-\d+-opened$/u;

const { corpus, labels } = v2Corpus(split);
const subjectOf = new Map(
  corpus.events.map(({ input }) => [input.idempotencyKey, input.subject])
);
const discussed = new Set(
  labels
    .filter(({ source }) => source !== "structural")
    .flatMap(({ links }) => links.map(({ to }) => to))
);
const inScope = ({ stratum, source, focal, links }: Label) =>
  kind === "chat"
    ? LABELLED.has(stratum) && source !== "structural"
    : PR_OPENED.test(focal) &&
      (discussed.has(subjectOf.get(focal) ?? "") ||
        links.some(({ to }) => to.startsWith("linear:")));
const inSample = (focal: string) =>
  Number.parseInt(hashRank(`blind:${focal}`).slice(0, 4), 16) / 0x1_00_00 <
  sample;
const focals = labels
  .filter((label) => inScope(label) && inSample(label.focal))
  .map(({ focal }) => focal);

const dir = new URL(
  `.work/${split}/blind-asof${kind === "pr" ? "-pr" : ""}${sample < 1 ? `-${Math.round(sample * 100)}` : ""}/`,
  import.meta.url
);
rmSync(dir, { recursive: true, force: true });
const packets = asOfStreams(
  corpus.events.map(({ input }) => input),
  focals,
  streams
);
for (const stream of packets) {
  const streamDir = new URL(`stream-${stream[0]?.stream ?? 0}/`, dir);
  mkdirSync(streamDir, { recursive: true });
  for (const packet of stream) {
    writeFileSync(
      new URL(
        `packet-${String(packet.index).padStart(3, "0")}.json`,
        streamDir
      ),
      `${JSON.stringify(packet, null, 1)}\n`
    );
  }
}
process.stdout.write(
  `${focals.length} focals in ${streams} as-of streams under ${dir.pathname}\n`
);
