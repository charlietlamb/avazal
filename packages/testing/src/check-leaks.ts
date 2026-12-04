import { ListBucketsCommand } from "@aws-sdk/client-s3";
import { ListQueuesCommand } from "@aws-sdk/client-sqs";
import { Console, Effect } from "effect";
import { localstackS3, localstackSqs, localstackUrl } from "./aws/localstack";
import { TEST_BUCKET_PREFIX } from "./aws/test-bucket";
import { TEST_QUEUE_PREFIX } from "./aws/test-queue";
import {
  adminDatabaseUrl,
  adminQuery,
  TEST_DATABASE_PREFIX,
} from "./test-database-config";

const leakedDatabases = Effect.gen(function* () {
  const rows = yield* adminQuery(
    yield* adminDatabaseUrl,
    `SELECT datname FROM pg_database WHERE starts_with(datname, '${TEST_DATABASE_PREFIX}')`
  );
  return rows.map((row) => String(row.datname));
});

const leakedQueues = Effect.gen(function* () {
  const client = localstackSqs(yield* localstackUrl);
  const { QueueUrls } = yield* Effect.promise(() =>
    client.send(new ListQueuesCommand({ QueueNamePrefix: TEST_QUEUE_PREFIX }))
  );
  client.destroy();
  return QueueUrls ?? [];
});

const leakedBuckets = Effect.gen(function* () {
  const client = localstackS3(yield* localstackUrl);
  const { Buckets } = yield* Effect.promise(() =>
    client.send(new ListBucketsCommand({}))
  );
  client.destroy();
  return (Buckets ?? []).flatMap(({ Name }) =>
    Name?.startsWith(TEST_BUCKET_PREFIX) ? [Name] : []
  );
});

const program = Effect.gen(function* () {
  const leaks = [
    ...(yield* leakedDatabases),
    ...(yield* leakedQueues),
    ...(yield* leakedBuckets),
  ];
  yield* Console.log(`test resources left behind: ${leaks.length}`);
  for (const leak of leaks) {
    yield* Console.log(leak);
  }
  if (leaks.length > 0) {
    return yield* Effect.die("test resources leaked");
  }
});

Effect.runPromise(program);
