import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { Effect, Random } from "effect";
import { localstackUrl } from "./test-queue";

export const TEST_BUCKET_PREFIX = "test-";

export const localstackS3 = (endpoint: string) =>
  new S3Client({
    endpoint,
    forcePathStyle: true,
    region: "us-east-2",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });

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
  const suffix = (yield* Random.nextIntBetween(0, 2 ** 31)).toString(36);
  const bucket = yield* Effect.acquireRelease(
    Effect.promise(async () => {
      const name = `${TEST_BUCKET_PREFIX}${suffix}`;
      await client.send(
        new CreateBucketCommand({
          Bucket: name,
          CreateBucketConfiguration: { LocationConstraint: "us-east-2" },
        })
      );
      return name;
    }),
    (name) => Effect.promise(() => emptyAndDelete(client, name))
  );
  return { bucket, client } satisfies TestBucketShape;
});
