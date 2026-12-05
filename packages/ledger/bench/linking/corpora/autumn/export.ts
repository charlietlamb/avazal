import { randomBytes } from "node:crypto";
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
import {
  ensurePrivateDir,
  existsPrivate,
  readPrivate,
  UnsafePrivatePath,
  writePrivate,
} from "../../private-files";
import { ReadOnlyDatabase } from "./connection";
import { type ChannelKind, release } from "./release";
import { contentHash, encodeLine } from "./row";
import { makeScrubber } from "./scrub";
import {
  ExportRefused,
  listChannels,
  readSlack,
  refuseWritableSession,
} from "./source";
import { verifyExport } from "./verify";

const OUT = `${import.meta.dir}/.private`;
const SALT = /^[0-9a-f]{64}$/u;
const SALT_BYTES = 32;
const SALT_FILE = "pseudonym-salt";
const MESSAGES = "messages.jsonl";
const SUMMARY = "summary.json";
const DAY_MS = 24 * 60 * 60 * 1000;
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

const channelKind = (kind: string, shared: string): ChannelKind => {
  if (shared !== "none") {
    return "shared";
  }
  return kind === "private" ? "private" : "public";
};

const Live = CryptoDecryptOnlyLive.pipe(Layer.provideMerge(ReadOnlyDatabase));

const safely = <A>(run: () => A) =>
  Effect.try({
    try: run,
    catch: (error) =>
      new ExportRefused({
        reason:
          error instanceof UnsafePrivatePath
            ? error.message
            : "could not write the private output directory",
      }),
  });

const freshOutput = safely(() => {
  ensurePrivateDir(OUT);
  const existing = [MESSAGES, SUMMARY].filter((name) =>
    existsPrivate(OUT, name)
  );
  if (existing.length > 0) {
    throw new UnsafePrivatePath(
      `${existing.join(" and ")} already in ${OUT}. Move them away first; every export starts from fresh output.`
    );
  }
});

const salt = Effect.flatMap(
  safely(() => {
    const existing = readPrivate(OUT, SALT_FILE);
    if (existing !== undefined) {
      return existing.trim();
    }
    const fresh = randomBytes(SALT_BYTES).toString("hex");
    writePrivate(OUT, SALT_FILE, fresh, { replace: false });
    return fresh;
  }),
  (value) =>
    SALT.test(value)
      ? Effect.succeed(value)
      : new ExportRefused({
          reason:
            "pseudonym-salt is not 64 hex characters. Restore it, or delete it to start a new pseudonym space.",
        })
);

const exportWindow = (window: typeof Export.Type) =>
  Effect.gen(function* () {
    yield* freshOutput;
    yield* refuseWritableSession;
    const slack = yield* readSlack(window);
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
    const sensitive = {
      channels: slack.conversations.map(({ name }) => name),
      people: slack.people
        .filter(({ kind }) => kind === "person")
        .flatMap(({ names }) => names),
      places: slack.companies,
      stamps: new Set(
        slack.messages.flatMap(({ externalId, threadRootId }) => [
          externalId,
          ...(threadRootId === null ? [] : [threadRootId]),
        ])
      ),
    };
    const kindOf = new Map(
      slack.conversations.map(({ externalId, kind, shared }) => [
        scrubber.channelOf(externalId),
        channelKind(kind, shared),
      ])
    );
    const { rows, droppedByReleaseCheck, skipped, slices } = release({
      channelOf,
      kindOf,
      messages: slack.messages,
      scrubber,
      sensitive,
    });
    const jsonl = rows.map((row) => `${encodeLine(row)}\n`).join("");
    let leaks: Record<string, number> = {};
    const written = yield* safely(() =>
      writePrivate(OUT, MESSAGES, jsonl, {
        replace: false,
        accept: (content) => {
          leaks = verifyExport(content, sensitive);
          return Object.keys(leaks).length === 0;
        },
      })
    );
    if (written === undefined) {
      return yield* new ExportRefused({
        reason: `the release check found possible leaks, so nothing was written. Lines per category: ${JSON.stringify(leaks)}`,
      });
    }
    const summary = {
      sha256: contentHash(jsonl),
      days: Math.round(
        (window.until.getTime() - window.since.getTime()) / DAY_MS
      ),
      channels: window.channels.length,
      skipped,
      droppedByReleaseCheck,
      slices,
      redactions: scrubber.redactions(),
    };
    yield* safely(() =>
      writePrivate(OUT, SUMMARY, `${JSON.stringify(summary, null, 2)}\n`, {
        replace: false,
      })
    );
    yield* Console.log(JSON.stringify(summary, null, 2));
    yield* Console.log(`wrote ${OUT}/${MESSAGES} and ${SUMMARY}`);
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
