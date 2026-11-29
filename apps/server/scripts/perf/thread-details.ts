import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../../tests/api-client";
import {
  accountState,
  connectWithSession,
  events,
} from "../../tests/worker/worker-harness";

const THREADS = 24;
const WARMUP = 10;
const RUNS = 100;

export const threadDetails = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const { accountId, session } = yield* connectWithSession("bench-details");
  yield* eventually(
    accountState(accountId),
    (state) => state?.status === "Live"
  );
  let historyId = 0;
  for (let index = 0; index < THREADS; index++) {
    const delivered = yield* fake.deliver({
      from: `Sender ${index} <sender${index}@example.com>`,
      subject: `Thread ${index}`,
      text: `Body ${index}`,
      internalDate: Date.now() - index * 60_000,
    });
    historyId = delivered.historyId;
  }
  yield* (yield* NotifyMailbox).notify({
    emailAddress: "owner@example.com",
    historyId: historyId + 1,
  });
  yield* eventually(
    events(accountId),
    (rows) =>
      rows.filter((row) => row.type === "message.synced").length === THREADS
  );
  const client = yield* apiClient(session);
  const listed = yield* client(`/v1/mail/threads?limit=${THREADS}`);
  const ids = (listed.body as { threads: { id: string }[] }).threads.map(
    (thread) => thread.id
  );
  const once = Effect.gen(function* () {
    const began = performance.now();
    const response = yield* client(`/v1/mail/thread-details?ids=${ids}`);
    if (response.status !== 200) {
      return yield* Effect.dieMessage(`details responded ${response.status}`);
    }
    if ((response.body as unknown[]).length !== THREADS) {
      return yield* Effect.dieMessage("details missed threads");
    }
    return performance.now() - began;
  });
  yield* Effect.repeatN(once, WARMUP - 1);
  const timings = yield* Effect.replicateEffect(once, RUNS);
  return { budgetMs: 150, timings };
}).pipe(Effect.provide(ApiHarness), Effect.scoped);
