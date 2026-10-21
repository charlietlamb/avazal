import { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer } from "effect";
import {
  ContactSearch,
  ContactSearchLive,
} from "../src/services/contact-search";
import { NOW, seedMailbox } from "../tests/seed";

const SCENARIOS = ["contacts-search"];
const CONTACTS = 10_000;
const QUERIES = 500;
const CHUNK = 1000;
const BUDGET_P95_MS = 30;
const STRENGTHS = ["strong", "good", "weak", "none"];
const FIRST = ["Maya", "Mark", "Lena", "Sam", "Priya", "Omar", "Ines", "Theo"];
const LAST = ["Chen", "Marsh", "Ortiz", "Shah", "Malik", "Rossi", "Park"];

const pick = <A>(values: readonly A[], index: number) =>
  values[index % values.length] as A;

const people = Array.from({ length: CONTACTS }, (_, index) => {
  const first = pick(FIRST, index);
  const last = pick(LAST, Math.floor(index / FIRST.length));
  return {
    id: `cnt_bench${index}`,
    name: `${first} ${last} ${index}`,
    addresses: [
      `${first.toLowerCase()}.${last.toLowerCase()}${index}@corp${index % 97}.example`,
      ...(index % 3 === 0
        ? [`${first.toLowerCase()}${index}@home.example`]
        : []),
    ],
    strength: pick(STRENGTHS, index),
    lastEmailedAt: new Date(NOW.getTime() - index * 60_000),
  };
});

const QUERY_TEXT = [
  "m",
  "ma",
  "may",
  "maya.chen1",
  "chen",
  "mars",
  "priya",
  "o",
  "zz",
  "maya.chen8@corp8.example",
];

const percentile = (values: readonly number[], fraction: number) => {
  const sorted = [...values].sort((left, right) => left - right);
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ??
    0
  );
};

const program = Effect.gen(function* () {
  const db = yield* Database;
  const box = yield* seedMailbox("search-bench", "olive@acme.test");
  const owner = { organizationId: box.organizationId, userId: box.userId };
  for (let start = 0; start < CONTACTS; start += CHUNK) {
    const chunk = people.slice(start, start + CHUNK);
    yield* Effect.promise(async () => {
      await db.insert(contact).values(
        chunk.map((person) => ({
          id: person.id,
          ...owner,
          name: person.name,
          strength: person.strength,
          lastEmailedAt: person.lastEmailedAt,
          createdAt: NOW,
          updatedAt: NOW,
        }))
      );
      await db.insert(contactEmail).values(
        chunk.flatMap((person) =>
          person.addresses.map((address) => ({
            ...owner,
            address,
            contactId: person.id,
          }))
        )
      );
    });
  }
  yield* Effect.promise(() => db.execute("analyze contacts, contact_emails"));
  const search = yield* ContactSearch;
  for (const text of QUERY_TEXT) {
    yield* search.search(owner, text);
  }
  const timings: number[] = [];
  for (let index = 0; index < QUERIES; index += 1) {
    const started = performance.now();
    yield* search.search(owner, pick(QUERY_TEXT, index));
    timings.push(performance.now() - started);
  }
  const p95 = Math.round(percentile(timings, 0.95) * 100) / 100;
  console.log(
    JSON.stringify({
      scenario: "contacts-search",
      contacts: CONTACTS,
      queries: QUERIES,
      p50Ms: Math.round(percentile(timings, 0.5) * 100) / 100,
      p95Ms: p95,
      budgetP95Ms: BUDGET_P95_MS,
    })
  );
  if (p95 > BUDGET_P95_MS) {
    process.exitCode = 1;
  }
});

const scenario = process.argv[2];
if (scenario === undefined || !SCENARIOS.includes(scenario)) {
  console.error(`usage: bun run bench:api <${SCENARIOS.join("|")}>`);
  process.exit(1);
}

await Effect.runPromise(
  program.pipe(
    Effect.provide(ContactSearchLive.pipe(Layer.provideMerge(TestDatabase))),
    Effect.scoped
  )
);
