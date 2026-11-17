import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { DocumentContentStoreLive } from "@avazal/documents/repositories/content-store";
import { JobQueueLive } from "@avazal/jobs";
import { SqsClientLive } from "@avazal/jobs/sqs-client";
import { AttachmentStoreLive } from "@avazal/mail/services/attachments/s3-attachment-store";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { KeyLifecycle } from "@/keys/key-lifecycle";
import { KeyLifecycleLive } from "@/keys/repositories/key-lifecycle-live";

const scope = process.argv[2];

const RotateLive = KeyLifecycleLive.pipe(
  Layer.provide(DocumentContentStoreLive),
  Layer.provide(AttachmentStoreLive),
  Layer.provide(
    Layer.mergeAll(
      CryptoLive.pipe(
        Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
      ),
      JobQueueLive.pipe(Layer.provide(SqsClientLive))
    )
  )
);

BunRuntime.runMain(
  scope === undefined
    ? Effect.dieMessage("usage: rotate.ts <chat:id | mail:id | org:id>")
    : Effect.flatMap(KeyLifecycle, (keys) => keys.rotate(scope)).pipe(
        Effect.provide(RotateLive)
      )
);
