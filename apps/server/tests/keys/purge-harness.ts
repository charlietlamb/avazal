import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { TestDocumentContentStore } from "@avazal/documents/testing/testing";
import { type Envelope, JobQueue } from "@avazal/jobs";
import { TestAttachmentStore } from "@avazal/mail/services/attachments/test-attachment-store";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer, TestContext } from "effect";
import { KeyLifecycleLive } from "../../src/keys/repositories/key-lifecycle-live";

export const queued: Envelope[] = [];
const Queue = Layer.succeed(JobQueue, {
  send: (envelope) =>
    Effect.sync(() => {
      queued.push(envelope);
    }),
  sendBatch: (envelopes) =>
    Effect.sync(() => {
      queued.push(...envelopes);
    }),
  consume: () => Effect.never,
});

export const PurgeHarness = KeyLifecycleLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(Queue, TestAttachmentStore, TestDocumentContentStore)
  ),
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);
