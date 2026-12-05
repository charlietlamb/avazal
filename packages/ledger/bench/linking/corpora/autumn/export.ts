import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { Console, Effect, Layer, Schema } from "effect";
import { contentHash, encodeLine } from "./row";
import { toRows } from "./rows";
import { makeScrubber } from "./scrub";
import { readSlack, refuseWritableRole } from "./source";
import { summarize } from "./stats";

const OUT = `${import.meta.dir}/.private`;
const PRIVATE = { mode: 0o600 } as const;

const Flags = Schema.Struct({
  org: Schema.NonEmptyTrimmedString,
  channels: Schema.split(","),
  since: Schema.Date,
  until: Schema.Date,
});

const flags = Schema.decodeUnknown(Flags)(
  parseArgs({
    options: {
      org: { type: "string" },
      channels: { type: "string" },
      since: { type: "string" },
      until: { type: "string" },
    },
  }).values
);

const salt = Effect.sync(() => {
  const path = `${OUT}/pseudonym-salt`;
  if (!existsSync(path)) {
    writeFileSync(path, randomBytes(32).toString("hex"), PRIVATE);
  }
  return readFileSync(path, "utf8").trim();
});

const exportWindow = (window: typeof Flags.Type) =>
  Effect.gen(function* () {
    yield* refuseWritableRole;
    const slack = yield* readSlack(window);
    mkdirSync(OUT, { recursive: true, mode: 0o700 });
    const scrubber = makeScrubber({ ...slack, salt: yield* salt });
    const channelOf = new Map(
      slack.conversations.map(({ id, externalId, name }) => [
        id,
        scrubber.scrub(name ?? externalId),
      ])
    );
    const rows = toRows(slack.messages, channelOf, scrubber);
    const jsonl = rows.map((row) => `${encodeLine(row)}\n`).join("");
    writeFileSync(`${OUT}/messages.jsonl`, jsonl, PRIVATE);
    const summary = {
      sha256: contentHash(jsonl),
      since: window.since.toISOString(),
      until: window.until.toISOString(),
      redactions: scrubber.redactions(),
      ...summarize(rows),
    };
    writeFileSync(
      `${OUT}/summary.json`,
      `${JSON.stringify(summary, null, 2)}\n`,
      PRIVATE
    );
    yield* Console.log(JSON.stringify(summary, null, 2));
    yield* Console.log(`wrote ${OUT}/messages.jsonl and summary.json`);
  }).pipe(
    Effect.provide(
      CryptoLive.pipe(
        Layer.provideMerge(DatabaseLive),
        Layer.provide(DatabaseConfigLive)
      )
    )
  );

await Effect.runPromise(Effect.flatMap(flags, exportWindow));
