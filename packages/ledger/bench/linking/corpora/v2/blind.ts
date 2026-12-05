import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import {
  asOfStreams,
  blindFocals,
  bytesDigest,
  packetBytes,
} from "./blind-packets";
import { v2Corpus } from "./corpus";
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

const { corpus, preReview } = v2Corpus(split);
const inputs = corpus.events.map(({ input }) => input);
const focals = blindFocals(inputs, preReview, { kind, sample });

const dir = new URL(
  `.work/${split}/blind-asof${kind === "pr" ? "-pr" : ""}${sample < 1 ? `-${Math.round(sample * 100)}` : ""}/`,
  import.meta.url
);
rmSync(dir, { recursive: true, force: true });
for (const stream of asOfStreams(inputs, focals, streams)) {
  const streamDir = new URL(`stream-${stream[0]?.stream ?? 0}/`, dir);
  mkdirSync(streamDir, { recursive: true });
  const index = stream.map((packet) => {
    const file = `packet-${String(packet.index).padStart(3, "0")}.json`;
    const bytes = packetBytes(packet);
    writeFileSync(new URL(file, streamDir), bytes);
    return { file, focal: packet.focal, packet: bytesDigest(bytes) };
  });
  writeFileSync(
    new URL("digests.json", streamDir),
    `${JSON.stringify(index, null, 1)}
`
  );
}
process.stdout.write(
  `${focals.length} focals in ${streams} as-of streams under ${dir.pathname}\n`
);
