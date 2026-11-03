import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";
import { Effect } from "effect";
import {
  LOCALSTACK_REGION,
  localstackS3,
  localstackUrl,
  randomSuffix,
} from "./localstack";

export const TEST_BUCKET_PREFIX = "test-";

export interface TestBucketShape {
  readonly bucket: string;
  readonly client: S3Client;
}

const emptyAndDelete = async (client: S3Client, bucket: string) => {
  const listed = await client.send(
    new ListObjectsV2Command({ Bucket: bucket })
  );
  const keys = (listed.Contents ?? []).flatMap(({ Key }) =>
    Key === undefined ? [] : [{ Key }]
  );
  if (keys.length > 0) {
    await client.send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys } })
    );
  }
  await client.send(new DeleteBucketCommand({ Bucket: bucket }));
};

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
    (name) => Effect.promise(() => emptyAndDelete(client, name))
  );
  return { bucket, client } satisfies TestBucketShape;
});
