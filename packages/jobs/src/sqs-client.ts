import { SQSClient } from "@aws-sdk/client-sqs";
import { Config, Context, Effect, Layer, Option } from "effect";

export class SqsClient extends Context.Tag("@avazal/jobs/SqsClient")<
  SqsClient,
  SQSClient
>() {}

export const SqsClientLive = Layer.scoped(
  SqsClient,
  Effect.gen(function* () {
    const region = yield* Config.string("AWS_REGION").pipe(
      Config.withDefault("us-east-2")
    );
    const endpoint = yield* Config.option(
      Config.string("AWS_ENDPOINT_URL_SQS")
    );
    return yield* Effect.acquireRelease(
      Effect.sync(
        () =>
          new SQSClient({
            region,
            ...Option.match(endpoint, {
              onNone: () => ({}),
              onSome: (url) => ({ endpoint: url }),
            }),
          })
      ),
      (client) => Effect.sync(() => client.destroy())
    );
  })
);
