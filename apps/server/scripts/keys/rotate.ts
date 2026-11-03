import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseLive } from "@avazal/db/client";
import { DatabaseConfigLive } from "@avazal/db/config";
import { JobQueueLive } from "@avazal/jobs";
import { SqsClientLive } from "@avazal/jobs/sqs-client";
import { KeyLifecycle } from "@avazal/keys/key-lifecycle";
import { KeyLifecycleLive } from "@avazal/keys/key-lifecycle-live";
import { BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";

const scope = process.argv[2];

const RotateLive = KeyLifecycleLive.pipe(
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
