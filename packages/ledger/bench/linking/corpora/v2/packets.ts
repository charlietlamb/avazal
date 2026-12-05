import { mkdirSync, writeFileSync } from "node:fs";
import { Schema } from "effect";
import { type Trail, trailsOf } from "./github";
import { V2_SPLITS } from "./spec";

const { split, batches, perBatch } = Schema.decodeUnknownSync(
  Schema.Struct({
    split: Schema.Literal(...V2_SPLITS),
    batches: Schema.NumberFromString.pipe(Schema.int(), Schema.positive()),
    perBatch: Schema.NumberFromString.pipe(Schema.int(), Schema.positive()),
  })
)({
  split: process.argv[2],
  batches: process.argv[3] ?? "4",
  perBatch: process.argv[4] ?? "8",
});

const MIN_TITLE = 15;
const BODY = 600;

const packet = ({ pr, commits, deploys }: Trail) => ({
  pr: pr.number,
  title: pr.title,
  body: pr.body.slice(0, BODY),
  branch: pr.headRef,
  openedAt: pr.createdAt,
  mergedAt: pr.mergedAt,
  closedAt: pr.closedAt,
  files: pr.files.slice(0, 10),
  commits: commits.slice(0, 8).map(({ authoredDate, message }) => ({
    at: authoredDate,
    message: message.split("\n")[0],
  })),
  deploys: deploys.map(({ created_at, workflow, conclusion }) => ({
    at: created_at,
    workflow,
    conclusion,
  })),
});

const merged = trailsOf(split)
  .filter(({ pr }) => pr.mergedAt !== null && pr.title.length >= MIN_TITLE)
  .toSorted((a, b) => a.pr.createdAt.localeCompare(b.pr.createdAt));
const dir = new URL(`.work/${split}/`, import.meta.url);
mkdirSync(dir, { recursive: true });
for (let batch = 0; batch < batches; batch += 1) {
  const start =
    Math.floor(((batch + 0.5) * merged.length) / batches) -
    Math.floor(perBatch / 2);
  const trails = merged.slice(
    Math.max(0, start),
    Math.max(0, start) + perBatch
  );
  writeFileSync(
    new URL(`packets-${batch}.json`, dir),
    `${JSON.stringify({ split, batch, trails: trails.map(packet) }, null, 1)}\n`
  );
}
process.stdout.write(
  `${merged.length} candidate trails; ${batches} packets in ${dir.pathname}\n`
);
