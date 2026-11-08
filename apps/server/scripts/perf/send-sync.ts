import { localstackSqs } from "@avazal/testing/aws/localstack";
import { requiredEnv } from "@avazal/testing/lane-probe";
import { SendMessageCommand } from "@aws-sdk/client-sqs";

const [accountId, historyId, deduplicationId] = process.argv.slice(2);
if (!(accountId && historyId && deduplicationId)) {
  throw new Error("usage: send-sync.ts <accountId> <historyId> <dedupId>");
}

const sqs = localstackSqs(requiredEnv("AWS_ENDPOINT_URL_SQS"));
await sqs.send(
  new SendMessageCommand({
    QueueUrl: requiredEnv("MAIL_QUEUE_URL"),
    MessageGroupId: accountId,
    MessageDeduplicationId: deduplicationId,
    MessageBody: JSON.stringify({ _tag: "Sync", accountId, historyId }),
  })
);
sqs.destroy();
