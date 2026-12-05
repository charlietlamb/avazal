import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { asOfStreams } from "./blind-packets";
import { v2Corpus } from "./corpus";
import { hashRank } from "./github";
import { V2_SPLITS } from "./spec";

const { split, sample, streams } = Schema.decodeUnknownSync(
  Schema.Struct({
    split: Schema.Literal(...V2_SPLITS),
    sample: Schema.NumberFromString.pipe(Schema.between(0, 1)),
    streams: Schema.NumberFromString.pipe(Schema.int(), Schema.positive()),
  })
)({
  split: process.argv[2],
  sample: process.argv[3] ?? "1",
  streams: process.argv[4] ?? "1",
});

const LABELLED = new Set(["ticket", "chat-id", "chat-free"]);

const { corpus, labels } = v2Corpus(split);
const inSample = (focal: string) =>
  Number.parseInt(hashRank(`blind:${focal}`).slice(0, 4), 16) / 0x1_00_00 <
  sample;
const focals = labels
  .filter(
    ({ stratum, source, focal }) =>
      LABELLED.has(stratum) && source !== "structural" && inSample(focal)
  )
  .map(({ focal }) => focal);

const dir = new URL(
  `.work/${split}/blind-asof${sample < 1 ? `-${Math.round(sample * 100)}` : ""}/`,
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
      new URL(`packet-${String(packet.index).padStart(3, "0")}.json`, streamDir),
      `${JSON.stringify(packet, null, 1)}\n`
    );
  }
}
process.stdout.write(
  `${focals.length} focals in ${streams} as-of streams under ${dir.pathname}\n`
);
