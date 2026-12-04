import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { Effect, Layer } from "effect";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import { contactsOf, type Mail, seedMail, seedMailbox } from "../tests/seed";

const MESSAGES = 20_000;
const BUDGET_MS = 30_000;
const CHUNK = 2000;
const PEOPLE = 400;

const OWNER = "Olive Owner <olive@acme.test>";

const mailbox: Mail[] = Array.from({ length: MESSAGES }, (_, index) => {
  const person = `Person ${index % PEOPLE} <p${index % PEOPLE}@corp${index % 37}.example>`;
  const thread = `t${Math.floor(index / 4)}`;
  const outbound = index % 2 === 0;
  return {
    id: `b${index}`,
    thread,
    from: outbound ? OWNER : person,
    to: outbound ? person : OWNER,
    hoursAgo: MESSAGES - index,
  };
});

const program = Effect.gen(function* () {
  const box = yield* seedMailbox("bench", "olive@acme.test");
  for (let start = 0; start < MESSAGES; start += CHUNK) {
    yield* seedMail(box, mailbox.slice(start, start + CHUNK));
  }
  const projection = yield* ContactProjection;
  const started = performance.now();
  const messages = yield* projection.backfill(box.accountId);
  const elapsed = Math.round(performance.now() - started);
  const contacts = (yield* contactsOf(box.userId)).length;
  console.log(
    JSON.stringify({
      messages,
      contacts,
      elapsedMs: elapsed,
      budgetMs: BUDGET_MS,
    })
  );
  if (elapsed > BUDGET_MS) {
    process.exitCode = 1;
  }
});

await Effect.runPromise(
  program.pipe(
    Effect.provide(
      ContactProjectionLive.pipe(
        Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
        Layer.provideMerge(TestDatabase)
      )
    ),
    Effect.scoped
  )
);
