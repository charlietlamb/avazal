import { CreateBucketCommand, type S3Client } from "@aws-sdk/client-s3";
import { Effect } from "effect";
import {
  LOCALSTACK_REGION,
  localstackS3,
  localstackUrl,
  randomSuffix,
} from "./localstack";
import { emptyAndDeleteBucket } from "./localstack-resources";

export const TEST_BUCKET_PREFIX = "test-";

export interface TestBucketShape {
  readonly bucket: string;
  readonly client: S3Client;
}

export const makeTestBucket = Effect.gen(function* () {
  const endpoint = yield* localstackUrl;
  const client = yield* Effect.acquireRelease(
    Effect.sync(() => localstackS3(endpoint)),
    (created) => Effect.sync(() => created.destroy())
  );
  const suffix = yield* randomSuffix;
  const bucket = yield* Effect.acquireRelease(
    Effect.promise(async () => {
      const name = `${TEST_BUCKET_PREFIX}${suffix}`;
      await client.send(
        new CreateBucketCommand({
          Bucket: name,
          CreateBucketConfiguration: { LocationConstraint: LOCALSTACK_REGION },
        })
      );
      return name;
    }),
    (name) => Effect.promise(() => emptyAndDeleteBucket(client, name))
  );
  return { bucket, client } satisfies TestBucketShape;
});
