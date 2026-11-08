import { S3Client } from "@aws-sdk/client-s3";
import { SQSClient } from "@aws-sdk/client-sqs";
import { Config, Effect, Random } from "effect";

export const localstackUrl = Config.string("LOCALSTACK_URL").pipe(
  Config.withDefault("http://127.0.0.1:4566")
);

export const LOCALSTACK_REGION = "us-east-2";

export const localstackOptions = (endpoint: string) => ({
  endpoint,
  region: LOCALSTACK_REGION,
  credentials: { accessKeyId: "test", secretAccessKey: "test" },
});

export const localstackS3Options = (endpoint: string) => ({
  ...localstackOptions(endpoint),
  forcePathStyle: true,
});

export const localstackSqs = (endpoint: string) =>
  new SQSClient(localstackOptions(endpoint));

export const localstackS3 = (endpoint: string) =>
  new S3Client(localstackS3Options(endpoint));

export const randomSuffix = Effect.map(
  Random.nextIntBetween(0, 2 ** 31),
  (value) => value.toString(36)
);
