import { SQSClient } from "@aws-sdk/client-sqs";
import { awsClient } from "@avazal/config";
import { Context, Effect, Layer } from "effect";

export class SqsClient extends Context.Tag("@avazal/jobs/SqsClient")<
  SqsClient,
  SQSClient
>() {}

export const SqsClientLive = Layer.scoped(
  SqsClient,
  Effect.gen(function* () {
    const options = yield* awsClient("SQS");
    return yield* Effect.acquireRelease(
      Effect.sync(() => new SQSClient(options)),
      (client) => Effect.sync(() => client.destroy())
    );
  })
);
