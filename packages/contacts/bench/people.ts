import { GmailFake } from "@avazal/gmail-fake";
import { Effect } from "effect";
import { PeopleSync } from "../src/services/people-resource";
import { connectPeople, runPeople } from "../tests/people-harness";

const ENTRIES = 5000;
const KNOWN = 500;
const BUDGET_MS = 20_000;

const program = Effect.gen(function* () {
  const box = yield* connectPeople("bench-people", true, (mailbox) =>
    Array.from({ length: KNOWN }, (_, index) => ({
      id: `m${index}`,
      thread: `t${index}`,
      from: mailbox.email,
      to: `person${index}@corp${index % 17}.example`,
      hoursAgo: 1 + index,
    }))
  );
  const fake = yield* GmailFake;
  for (let index = 0; index < ENTRIES; index += 1) {
    yield* fake.people.addConnection({
      name: `Person ${index}`,
      email: `person${index}@corp${index % 17}.example`,
      photoUrl: `https://photos.example/${index}.png`,
      company: `Corp ${index % 17}`,
      title: "Engineer",
    });
  }
  const people = yield* PeopleSync;
  const started = performance.now();
  yield* people.sync(box.accountId);
  const fullMs = Math.round(performance.now() - started);
  const again = performance.now();
  yield* people.sync(box.accountId);
  const incrementalMs = Math.round(performance.now() - again);
  console.log(
    JSON.stringify({
      scenario: "people-sync",
      entries: ENTRIES,
      knownContacts: KNOWN,
      fullSyncMs: fullMs,
      incrementalMs,
      budgetMs: BUDGET_MS,
    })
  );
  if (fullMs > BUDGET_MS) {
    process.exitCode = 1;
  }
});

await runPeople(program);
