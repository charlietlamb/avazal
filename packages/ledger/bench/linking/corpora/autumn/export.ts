import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { parseArgs } from "node:util";
import { CryptoDecryptOnlyLive } from "@avazal/crypto/layers";
import {
  Cause,
  ConfigError,
  Console,
  Effect,
  Layer,
  Logger,
  LogLevel,
  Option,
  Predicate,
  Schema,
} from "effect";
import { ReadOnlyDatabase } from "./connection";
import { contentHash, encodeLine } from "./row";
import { toRows } from "./rows";
import { makeScrubber } from "./scrub";
import {
  ExportRefused,
  listChannels,
  readSlack,
  refuseWritableSession,
} from "./source";
import { summarize } from "./stats";
import { verifyExport } from "./verify";

const OUT = `${import.meta.dir}/.private`;
const SALT = /^[0-9a-f]{64}$/u;
const SALT_BYTES = 32;
const SLACK_CHANNEL_ID = /^[CG][A-Z0-9]{6,}$/u;

const ChannelIds = Schema.split(",").pipe(
  Schema.compose(
    Schema.NonEmptyArray(Schema.String.pipe(Schema.pattern(SLACK_CHANNEL_ID)))
  )
);

const Export = Schema.Struct({
  org: Schema.NonEmptyTrimmedString,
  channels: ChannelIds,
  since: Schema.Date,
  until: Schema.Date,
});

const List = Schema.Struct({
  org: Schema.NonEmptyTrimmedString,
  "list-channels": Schema.Literal(true),
});

const { values } = parseArgs({
  options: {
    org: { type: "string" },
    channels: { type: "string" },
    since: { type: "string" },
    until: { type: "string" },
    "list-channels": { type: "boolean" },
  },
});

const Live = CryptoDecryptOnlyLive.pipe(Layer.provideMerge(ReadOnlyDatabase));

const ensurePrivateDir = () => {
  mkdirSync(OUT, { recursive: true, mode: 0o700 });
  chmodSync(OUT, 0o700);
};

const writePrivate = (name: string, content: string) => {
  const path = `${OUT}/${name}`;
  writeFileSync(path, content, { mode: 0o600 });
  chmodSync(path, 0o600);
  return path;
};

const salt = Effect.suspend(() => {
  const path = `${OUT}/pseudonym-salt`;
  if (!existsSync(path)) {
    writePrivate("pseudonym-salt", randomBytes(SALT_BYTES).toString("hex"));
  }
  chmodSync(path, 0o600);
  const value = readFileSync(path, "utf8").trim();
  return SALT.test(value)
    ? Effect.succeed(value)
    : new ExportRefused({
        reason:
          "pseudonym-salt is not 64 hex characters. Restore it, or delete it to start a new pseudonym space.",
      });
});

const exportWindow = (window: typeof Export.Type) =>
  Effect.gen(function* () {
    yield* refuseWritableSession;
    const slack = yield* readSlack(window);
    ensurePrivateDir();
    const scrubber = makeScrubber({
      ...slack,
      channels: slack.conversations.map(({ externalId, name, shared }) => ({
        id: externalId,
        name,
        shared: shared !== "none",
      })),
      salt: yield* salt,
    });
    const channelOf = new Map(
      slack.conversations.map(({ id, externalId }) => [
        id,
        scrubber.channelOf(externalId),
      ])
    );
    const rows = toRows(slack.messages, channelOf, scrubber);
    const jsonl = rows.map((row) => `${encodeLine(row)}\n`).join("");
    const written = writePrivate("messages.jsonl", jsonl);
    const leaks = verifyExport(readFileSync(written, "utf8"), scrubber);
    if (Object.keys(leaks).length > 0) {
      rmSync(written);
      return yield* new ExportRefused({
        reason: `verify found possible leaks, messages.jsonl deleted. Lines per category: ${JSON.stringify(leaks)}`,
      });
    }
    const summary = {
      sha256: contentHash(jsonl),
      since: window.since.toISOString(),
      until: window.until.toISOString(),
      channels: window.channels.length,
      skipped: slack.messages.length - rows.length,
      redactions: scrubber.redactions(),
      ...summarize(rows),
    };
    writePrivate("summary.json", `${JSON.stringify(summary, null, 2)}\n`);
    yield* Console.log(JSON.stringify(summary, null, 2));
    yield* Console.log(`wrote ${OUT}/messages.jsonl and summary.json`);
  });

const printChannels = (org: string) =>
  Effect.gen(function* () {
    yield* refuseWritableSession;
    for (const { externalId, kind, name } of yield* listChannels(org)) {
      yield* Console.log(`${externalId}\t${kind}\t${name ?? ""}`);
    }
  });

const describeFailure = (cause: Cause.Cause<unknown>) => {
  const failure = Option.getOrUndefined(Cause.failureOption(cause));
  if (failure instanceof ExportRefused) {
    return `export refused: ${failure.reason}`;
  }
  if (ConfigError.isConfigError(failure)) {
    return `missing configuration: ${String(failure)}`;
  }
  const defect = failure ?? Option.getOrUndefined(Cause.dieOption(cause));
  if (Predicate.isTagged(defect, "DecryptOnly")) {
    return "export refused: a workspace in this org has no current data key, so there is nothing to decrypt. The export never creates keys.";
  }
  const field = (key: string) =>
    Predicate.hasProperty(defect, key) ? String(defect[key]) : undefined;
  const kind = field("_tag") ?? field("name") ?? "unknown";
  const code = Predicate.hasProperty(defect, "code")
    ? ` code ${String(defect.code)}`
    : "";
  return `export failed (${kind}${code}). Details are suppressed because they can contain decrypted content.`;
};

const program = Effect.suspend(() =>
  values["list-channels"] === true
    ? Effect.flatMap(Schema.decodeUnknown(List)(values), ({ org }) =>
        printChannels(org)
      )
    : Effect.flatMap(Schema.decodeUnknown(Export)(values), exportWindow)
).pipe(
  Effect.catchTag("ParseError", () =>
    Effect.fail(
      new ExportRefused({
        reason:
          "usage: --org <org id> --channels <C…,C…> --since <date> --until <date>, or --org <org id> --list-channels",
      })
    )
  ),
  Effect.provide(Live),
  Logger.withMinimumLogLevel(LogLevel.None)
);

if (import.meta.main) {
  const exit = await Effect.runPromiseExit(program);
  if (exit._tag === "Failure") {
    console.error(describeFailure(exit.cause));
    process.exitCode = 1;
  }
}
