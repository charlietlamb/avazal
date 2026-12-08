import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeTransport } from "../bench/ledger-transport";
import { probeQueries } from "../bench/query-probe";
import { serveLedger } from "../bench/serve";
import { seedBenchOrg } from "./support/bench-org";
import { Harness } from "./support/harness";

const SCALE = { events: 400, people: 40, asks: 30 };
const ASK_READ = /a\.kind, a\.reason, s\.kind as source_kind/;

it.live(Harness, 300_000)("ledger read queries", (it) => {
  it.effect(
    "inbox.list reads the asks once and carries the counts of inbox.counts",
    () =>
      Effect.gen(function* () {
        const { key } = yield* seedBenchOrg(SCALE);
        const send = makeTransport(yield* serveLedger, { key });
        const read = (operation: string, body: object) =>
          Effect.promise(() =>
            probeQueries(() =>
              Effect.runPromise(
                Effect.map(send(`/v1/${operation}`, body), (sent) => {
                  expect(sent.status).toBe(200);
                  return JSON.parse(sent.text);
                })
              )
            )
          );
        const listed = yield* read("inbox.list", { group: "needsYou" });
        const counted = yield* read("inbox.counts", {});
        const asked = listed.queries.filter(({ text }) => ASK_READ.test(text));
        expect(asked).toHaveLength(1);
        expect(listed.value.counts).toEqual(counted.value);
      }).pipe(Effect.scoped)
  );
});
