import { parseArgs } from "node:util";
import { Clock, Effect } from "effect";
import { seedBenchOrg } from "../tests/support/bench-org";
import { BENCH_QUERY } from "../tests/support/bench-org-events";
import { Harness } from "../tests/support/harness";
import { benchContext } from "./bench-context";
import { ledgerReads } from "./ledger-reads";
import { makeTransport } from "./ledger-transport";
import { measureAll } from "./measure";
import { finish } from "./report";
import { serveLedger } from "./serve";

const { values } = parseArgs({
  options: {
    events: { type: "string", default: "10000" },
    runs: { type: "string", default: "100" },
    warmup: { type: "string", default: "10" },
    query: { type: "string", default: BENCH_QUERY },
    out: { type: "string", default: ".e2e/ledger-bench-local.json" },
  },
});
const events = Number(values.events);
const runs = { runs: Number(values.runs), warmup: Number(values.warmup) };

const bench = Effect.gen(function* () {
  const began = yield* Clock.currentTimeMillis;
  const { key } = yield* seedBenchOrg(events);
  const seedSeconds = ((yield* Clock.currentTimeMillis) - began) / 1000;
  console.log(`seeded and settled ${events} events in ${seedSeconds}s`);
  const send = makeTransport(yield* serveLedger, key);
  const context = yield* benchContext(send, values.query);
  const results = yield* measureAll(send, ledgerReads(context), runs);
  return yield* finish(
    values.out,
    { mode: "local", events, seedSeconds, ...runs, context },
    results
  );
}).pipe(Effect.provide(Harness), Effect.scoped);

process.exit(await Effect.runPromise(bench));
