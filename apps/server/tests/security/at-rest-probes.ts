import { TestAiQueueResources } from "@avazal/ai/services/queue/test-ai-queue";
import { TestAttachmentBucket } from "@avazal/mail/services/attachments/test-attachment-store";
import { TestOutboxQueueResources } from "@avazal/mail/services/outbox/test-outbox-queue";
import { localstackUrl } from "@avazal/testing/aws/localstack";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import type { SQSClient } from "@aws-sdk/client-sqs";
import { Effect, Option, Schema } from "effect";

const RECORDER = "atRestRecorder";

const SentInput = Schema.Struct({
  MessageBody: Schema.optional(Schema.String),
  Entries: Schema.optional(
    Schema.Array(Schema.Struct({ MessageBody: Schema.String }))
  ),
});

const bodiesOf = (input: unknown) =>
  Option.match(Schema.decodeUnknownOption(SentInput)(input), {
    onNone: () => [],
    onSome: ({ MessageBody, Entries }) => [
      ...(MessageBody === undefined ? [] : [MessageBody]),
      ...(Entries ?? []).map((entry) => entry.MessageBody),
    ],
  });

const record = (client: SQSClient, bodies: string[]) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      client.middlewareStack.add(
        (next) => (args) => {
          bodies.push(...bodiesOf(args.input));
          return next(args);
        },
        { step: "initialize", name: RECORDER }
      )
    ),
    () => Effect.sync(() => client.middlewareStack.remove(RECORDER))
  );

export const recordQueueSends = Effect.gen(function* () {
  const bodies: string[] = [];
  const clients = new Set([
    (yield* TestQueue).client,
    (yield* TestOutboxQueueResources).client,
    (yield* TestAiQueueResources).realtime.client,
    (yield* TestAiQueueResources).backfill.client,
  ]);
  yield* Effect.forEach(clients, (client) => record(client, bodies));
  return { bodies: Effect.sync(() => [...bodies]) };
});

const LISTED_KEY = /<Key>([^<]+)<\/Key>/g;

export const bucketObjects = Effect.gen(function* () {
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
        const bytes = Buffer.from(await found.arrayBuffer());
        return { key, bytes: bytes.toString("latin1") };
      })
    );
  });
});
