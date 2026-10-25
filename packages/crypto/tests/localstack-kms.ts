import { localstackUrl } from "@avazal/testing/test-queue";
import {
  CreateKeyCommand,
  KMSClient,
  ScheduleKeyDeletionCommand,
} from "@aws-sdk/client-kms";
import { ConfigProvider, Effect, Layer } from "effect";

const MIN_PENDING_DAYS = 7;

const localstackKms = (endpoint: string) =>
  new KMSClient({
    endpoint,
    region: "us-east-2",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });

export const TestKmsKey = Layer.unwrapScoped(
  Effect.gen(function* () {
    const endpoint = yield* localstackUrl;
    const client = localstackKms(endpoint);
    const keyId = yield* Effect.acquireRelease(
      Effect.promise(async () => {
        const created = await client.send(
          new CreateKeyCommand({ Description: "avazal crypto test" })
        );
        return created.KeyMetadata?.KeyId ?? "";
      }),
      (id) =>
        Effect.promise(() =>
          client.send(
            new ScheduleKeyDeletionCommand({
              KeyId: id,
              PendingWindowInDays: MIN_PENDING_DAYS,
            })
          )
        ).pipe(Effect.ensuring(Effect.sync(() => client.destroy())))
    );
    return Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["DATA_KMS_KEY_ID", keyId],
          ["AWS_ENDPOINT_URL_KMS", endpoint],
          ["AWS_REGION", "us-east-2"],
          ["AWS_ACCESS_KEY_ID", "test"],
          ["AWS_SECRET_ACCESS_KEY", "test"],
        ])
      ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
    );
  })
);
