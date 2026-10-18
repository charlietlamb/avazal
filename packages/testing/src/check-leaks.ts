import { ListQueuesCommand } from "@aws-sdk/client-sqs";
import { Console, Effect } from "effect";
import {
  adminDatabaseUrl,
  adminQuery,
  TEST_DATABASE_PREFIX,
} from "./test-database";
import {
  localstackClient,
  localstackUrl,
  TEST_QUEUE_PREFIX,
} from "./test-queue";

const leakedDatabases = Effect.gen(function* () {
  const rows = yield* adminQuery(
    yield* adminDatabaseUrl,
    `SELECT datname FROM pg_database WHERE starts_with(datname, '${TEST_DATABASE_PREFIX}')`
  );
  return rows.map((row) => String(row.datname));
});

const leakedQueues = Effect.gen(function* () {
  const client = localstackClient(yield* localstackUrl);
  const { QueueUrls } = yield* Effect.promise(() =>
    client.send(new ListQueuesCommand({ QueueNamePrefix: TEST_QUEUE_PREFIX }))
  );
  client.destroy();
  return QueueUrls ?? [];
});

const program = Effect.gen(function* () {
  const leaks = [...(yield* leakedDatabases), ...(yield* leakedQueues)];
  yield* Console.log(`test resources left behind: ${leaks.length}`);
  for (const leak of leaks) {
    yield* Console.log(leak);
  }
  if (leaks.length > 0) {
    return yield* Effect.die("test resources leaked");
  }
});

Effect.runPromise(program);
