import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { format, promisify } from "node:util";
import { TestAiQueueResources } from "@avazal/ai/services/queue/test-ai-queue";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { TestAttachmentBucket } from "@avazal/mail/services/attachments/test-attachment-store";
import { TestOutboxQueueResources } from "@avazal/mail/services/outbox/test-outbox-queue";
import { localstackUrl } from "@avazal/testing/aws/localstack";
import { TestQueue, type TestQueueShape } from "@avazal/testing/aws/test-queue";
import { adminQuery } from "@avazal/testing/test-database-config";
import { ReceiveMessageCommand } from "@aws-sdk/client-sqs";
import { Config, Effect, Redacted } from "effect";

const run = promisify(execFile);
const MAJOR = /(\d+)\.\d+/;
const DUMP_BUFFER = 512 * 1024 * 1024;
const PEEKS = 3;

const majorOf = (version: string) => Number(MAJOR.exec(version)?.[1] ?? 0);

const pgDumpCandidates = (major: number) => [
  "pg_dump",
  `/opt/homebrew/opt/postgresql@${major}/bin/pg_dump`,
  `/usr/local/opt/postgresql@${major}/bin/pg_dump`,
  `/usr/lib/postgresql/${major}/bin/pg_dump`,
];

const usableDump = async (binary: string, major: number) => {
  if (binary.startsWith("/") && !existsSync(binary)) {
    return false;
  }
  try {
    const { stdout } = await run(binary, ["--version"]);
    return majorOf(stdout) >= major;
  } catch {
    return false;
  }
};

export const pgDumpData = Effect.gen(function* () {
  const url = Redacted.value((yield* DatabaseConfig).url);
  const configured = yield* Config.option(Config.string("PG_DUMP"));
  const [server] = yield* adminQuery(url, "SHOW server_version");
  const major = majorOf(String(server?.server_version ?? ""));
  return yield* Effect.promise(async () => {
    const candidates =
      configured._tag === "Some" ? [configured.value] : pgDumpCandidates(major);
    for (const binary of candidates) {
      if (await usableDump(binary, major)) {
        const { stdout } = await run(
          binary,
          ["--data-only", "--no-owner", "--no-privileges", url],
          { maxBuffer: DUMP_BUFFER }
        );
        return stdout;
      }
    }
    throw new Error(
      `no pg_dump for server ${major} in ${candidates.join(", ")}; set PG_DUMP`
    );
  });
});

const LISTED_KEY = /<Key>([^<]+)<\/Key>/g;

export const bucketContents = Effect.gen(function* () {
  const { bucket } = yield* TestAttachmentBucket;
  const endpoint = yield* localstackUrl;
  return yield* Effect.promise(async () => {
    const listing = await fetch(`${endpoint}/${bucket}?list-type=2`);
    const keys = [...(await listing.text()).matchAll(LISTED_KEY)].map(
      ([, key]) => key ?? ""
    );
    return Promise.all(
      keys.map(async (key) => {
        const found = await fetch(`${endpoint}/${bucket}/${key}`);
        const headers = [...found.headers.entries()]
          .map(([name, value]) => `${name}: ${value}`)
          .join("\n");
        const body = Buffer.from(await found.arrayBuffer()).toString("latin1");
        return { key, text: `${key}\n${headers}\n${body}` };
      })
    );
  });
});

const peek = (queue: TestQueueShape, queueUrl: string) =>
  Effect.promise(async () => {
    const bodies: string[] = [];
    for (let attempt = 0; attempt < PEEKS; attempt += 1) {
      const received = await queue.client.send(
        new ReceiveMessageCommand({
          QueueUrl: queueUrl,
          MaxNumberOfMessages: 10,
          VisibilityTimeout: 0,
          WaitTimeSeconds: 0,
          MessageAttributeNames: ["All"],
        })
      );
      bodies.push(
        ...(received.Messages ?? []).map(
          (message) =>
            `${message.Body ?? ""}\n${JSON.stringify(message.MessageAttributes ?? {})}`
        )
      );
    }
    return bodies;
  });

export const queuedMessages = Effect.gen(function* () {
  const ai = yield* TestAiQueueResources;
  const queues = [
    yield* TestQueue,
    yield* TestOutboxQueueResources,
    ai.realtime,
    ai.backfill,
  ];
  const peeked = yield* Effect.forEach(queues, (queue) =>
    Effect.zipWith(
      peek(queue, queue.queueUrl),
      peek(queue, queue.deadLetterQueueUrl),
      (live, dead) => [...live, ...dead]
    )
  );
  return { queues: queues.length * 2, bodies: peeked.flat() };
});

const CONSOLE_METHODS = [
  "log",
  "info",
  "warn",
  "error",
  "debug",
  "trace",
] as const;

export const captureConsole = Effect.acquireRelease(
  Effect.sync(() => {
    const lines: string[] = [];
    const originals = CONSOLE_METHODS.map((method) => {
      const original = console[method];
      console[method] = (...args: unknown[]) => {
        lines.push(format(...args));
        original(...args);
      };
      return [method, original] as const;
    });
    return { lines, originals };
  }),
  ({ originals }) =>
    Effect.sync(() => {
      for (const [method, original] of originals) {
        console[method] = original;
      }
    })
).pipe(Effect.map(({ lines }) => ({ lines: Effect.sync(() => [...lines]) })));
