import {
  CreateAliasCommand,
  CreateKeyCommand,
  KMSClient,
  ListAliasesCommand,
} from "@aws-sdk/client-kms";
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  ListQueuesCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";

const [action = "create", prefix = "mail"] = process.argv.slice(2);
const endpoint = process.env.LOCALSTACK_URL ?? "http://127.0.0.1:4566";
const region = "us-east-2";
const options = {
  endpoint,
  region,
  credentials: { accessKeyId: "test", secretAccessKey: "test" },
};
const sqs = new SQSClient(options);
const s3 = new S3Client({ ...options, forcePathStyle: true });
const kms = new KMSClient(options);

const bucketPrefix = prefix.replaceAll("_", "-").toLowerCase();
const bucket = `${bucketPrefix}-attachments`;
const keyAlias = "alias/avazal-data";

const QUEUES = [
  {
    env: "MAIL_QUEUE_URL",
    name: "sync.fifo",
    dlq: "sync-dlq.fifo",
    fifo: true,
  },
  { env: "AI_QUEUE_URL", name: "ai", dlq: "ai-dlq", fifo: false },
  {
    env: "AI_BACKFILL_QUEUE_URL",
    name: "ai-backfill",
    dlq: "ai-backfill-dlq",
    fifo: false,
  },
  { env: "OUTBOX_QUEUE_URL", name: "outbox", dlq: "outbox-dlq", fifo: false },
] as const;

const createQueue = async (
  name: string,
  attributes: Record<string, string>
) => {
  const created = await sqs.send(
    new CreateQueueCommand({
      QueueName: `${prefix}-${name}`,
      Attributes: attributes,
    })
  );
  return created.QueueUrl ?? "";
};

const queueArn = async (url: string) => {
  const result = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: url,
      AttributeNames: ["QueueArn"],
    })
  );
  return result.Attributes?.QueueArn ?? "";
};

const createQueues = async () => {
  const urls: string[] = [];
  for (const queue of QUEUES) {
    const kind: Record<string, string> = queue.fifo
      ? { FifoQueue: "true" }
      : {};
    const dlqArn = await queueArn(await createQueue(queue.dlq, kind));
    const url = await createQueue(queue.name, {
      ...kind,
      VisibilityTimeout: "60",
      RedrivePolicy: JSON.stringify({
        deadLetterTargetArn: dlqArn,
        maxReceiveCount: "5",
      }),
    });
    urls.push(`export ${queue.env}=${url}`);
  }
  return urls;
};

const createBucket = async () => {
  await s3
    .send(
      new CreateBucketCommand({
        Bucket: bucket,
        CreateBucketConfiguration: { LocationConstraint: region },
      })
    )
    .catch((error: { name?: string }) => {
      if (error.name !== "BucketAlreadyOwnedByYou") {
        throw error;
      }
    });
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: ["*"],
            AllowedMethods: ["PUT"],
            AllowedHeaders: ["*"],
            MaxAgeSeconds: 3000,
          },
        ],
      },
    })
  );
  return [`export ATTACHMENTS_BUCKET=${bucket}`];
};

const createKey = async () => {
  const aliases = await kms.send(new ListAliasesCommand({}));
  const existing = (aliases.Aliases ?? []).some(
    (alias) => alias.AliasName === keyAlias && alias.TargetKeyId !== undefined
  );
  if (!existing) {
    const created = await kms.send(
      new CreateKeyCommand({ Description: "Avazal data key (e2e only)" })
    );
    await kms.send(
      new CreateAliasCommand({
        AliasName: keyAlias,
        TargetKeyId: created.KeyMetadata?.KeyId,
      })
    );
  }
  return [`export DATA_KMS_KEY_ID=${keyAlias}`];
};

const deleteAll = async () => {
  const listed = await sqs.send(
    new ListQueuesCommand({ QueueNamePrefix: `${prefix}-` })
  );
  await Promise.all(
    (listed.QueueUrls ?? []).map((url) =>
      sqs.send(new DeleteQueueCommand({ QueueUrl: url }))
    )
  );
  const objects = await s3
    .send(new ListObjectsV2Command({ Bucket: bucket }))
    .catch(() => undefined);
  const keys = (objects?.Contents ?? []).map((object) => ({ Key: object.Key }));
  if (keys.length > 0) {
    await s3.send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys } })
    );
  }
  await s3
    .send(new DeleteBucketCommand({ Bucket: bucket }))
    .catch(() => undefined);
};

if (action === "delete") {
  await deleteAll();
} else {
  const lines = [
    ...(await createQueues()),
    ...(await createBucket()),
    ...(await createKey()),
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}
