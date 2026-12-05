import { mkdirSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { v2Corpus } from "./corpus";
import { labelsDir } from "./review";
import { V2_SPLITS } from "./spec";

const split = Schema.decodeUnknownSync(Schema.Literal(...V2_SPLITS))(
  process.argv[2]
);
const { corpus, labels, digests } = v2Corpus(split);
const byKey = new Map(
  corpus.events.map(({ input }) => [input.idempotencyKey, input])
);
const queue = labels
  .filter(({ status }) => status === "disputed")
  .map(({ focal, stratum, verdict, links, note }) => {
    const input = byKey.get(focal);
    return {
      focal,
      stratum,
      at: input?.occurredAt,
      subject: input?.subject,
      title: input?.title,
      text: input?.text,
      packets: [...(digests.get(focal) ?? [])],
      proposed: { verdict, links },
      disagreement: note,
    };
  });
const dir = labelsDir(split);
mkdirSync(dir, { recursive: true });
writeFileSync(
  new URL("queue.json", dir),
  `${JSON.stringify(queue, null, 1)}\n`
);
process.stdout.write(
  `${queue.length} disputed labels queued for adjudication\n`
);
