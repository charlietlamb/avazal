import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { Effect, Layer } from "effect";
import { ContactBook, ContactBookLive } from "../src/services/contact-book";
import { seedBenchContacts } from "./contacts-search";

const RUNS = 500;
const WARMUP = 10;
const BUDGET_MS = 30;

export const contactsList = Effect.gen(function* () {
  const owner = yield* seedBenchContacts("list-bench");
  const book = yield* ContactBook;
  for (let index = 0; index < WARMUP; index += 1) {
    yield* book.list(owner);
  }
  const timings: number[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    const started = performance.now();
    yield* book.list(owner);
    timings.push(performance.now() - started);
  }
  return { budgetMs: BUDGET_MS, timings };
}).pipe(
  Effect.provide(
    ContactBookLive.pipe(
      Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
      Layer.provideMerge(TestDatabase)
    )
  ),
  Effect.scoped
);
