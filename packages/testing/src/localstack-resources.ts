import {
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";
import {
  CreateQueueCommand,
  GetQueueAttributesCommand,
  type SQSClient,
} from "@aws-sdk/client-sqs";

export const createQueue = async (
  client: SQSClient,
  name: string,
  attributes: Record<string, string>
) => {
  const created = await client.send(
    new CreateQueueCommand({ QueueName: name, Attributes: attributes })
  );
  return created.QueueUrl ?? "";
};

export const queueArn = async (client: SQSClient, queueUrl: string) => {
  const { Attributes } = await client.send(
    new GetQueueAttributesCommand({
      QueueUrl: queueUrl,
      AttributeNames: ["QueueArn"],
    })
  );
  return Attributes?.QueueArn ?? "";
};

export const emptyAndDeleteBucket = async (
  client: S3Client,
  bucket: string
) => {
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
