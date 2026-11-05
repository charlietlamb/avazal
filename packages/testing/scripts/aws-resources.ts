import {
  CreateAliasCommand,
  CreateKeyCommand,
  KMSClient,
  ListAliasesCommand,
} from "@aws-sdk/client-kms";
import { CreateBucketCommand, PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { DeleteQueueCommand, ListQueuesCommand } from "@aws-sdk/client-sqs";
import {
  LOCALSTACK_REGION,
  localstackOptions,
  localstackS3,
  localstackSqs,
} from "../src/localstack";
import {
  createQueue as createLocalQueue,
  emptyAndDeleteBucket,
  queueArn as localQueueArn,
} from "../src/localstack-resources";

const [action = "create", prefix = "mail"] = process.argv.slice(2);
const endpoint = process.env.LOCALSTACK_URL ?? "http://127.0.0.1:4566";
const sqs = localstackSqs(endpoint);
const s3 = localstackS3(endpoint);
const kms = new KMSClient(localstackOptions(endpoint));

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

const createQueue = (name: string, attributes: Record<string, string>) =>
  createLocalQueue(sqs, `${prefix}-${name}`, attributes);

const queueArn = (url: string) => localQueueArn(sqs, url);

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
        CreateBucketConfiguration: { LocationConstraint: LOCALSTACK_REGION },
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
  await emptyAndDeleteBucket(s3, bucket).catch(() => undefined);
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
