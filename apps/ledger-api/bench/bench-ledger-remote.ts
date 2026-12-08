import { parseArgs } from "node:util";
import {
  LEDGER_API_URL,
  LEDGER_KEY_ENV,
  LEDGER_URL_ENV,
} from "@avazal/ledger/api/endpoints";
import { Config, Effect, Redacted } from "effect";
import { BENCH_QUERY } from "../tests/support/bench-org-events";
import { benchContext } from "./bench-context";
import { ledgerReads } from "./ledger-reads";
import { makeTransport } from "./ledger-transport";
import { measureAll } from "./measure";
import { finish } from "./report";

const TRAILING_SLASHES = /\/+$/;
const MISSING_KEY = 2;

const { values } = parseArgs({
  options: {
    url: { type: "string" },
    runs: { type: "string", default: "30" },
    warmup: { type: "string", default: "3" },
    query: { type: "string", default: BENCH_QUERY },
    out: { type: "string", default: ".e2e/ledger-bench-remote.json" },
  },
});
const runs = { runs: Number(values.runs), warmup: Number(values.warmup) };

const bench = Effect.gen(function* () {
  const url = (
    values.url ??
    (yield* Config.string(LEDGER_URL_ENV).pipe(
      Config.withDefault(LEDGER_API_URL)
    ))
  ).replace(TRAILING_SLASHES, "");
  const key = yield* Config.redacted(LEDGER_KEY_ENV).pipe(Config.option);
  if (key._tag === "None") {
    console.error(
      `Set ${LEDGER_KEY_ENV} to an avl_ API key with ledger:read. Nothing was sent to ${url}.`
    );
    return MISSING_KEY;
  }
  const send = makeTransport(url, { key: Redacted.value(key.value) });
  const context = yield* benchContext(send, values.query);
  const results = yield* measureAll(
    send,
    ledgerReads(context).filter((read) => !read.options.session),
    runs
  );
  return yield* finish(values.out, { mode: "remote", url, ...runs }, results);
});

process.exit(await Effect.runPromise(bench));
