import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { benchContext } from "../bench/bench-context";
import { ledgerReads, TOOLS_LIST_TOKENS } from "../bench/ledger-reads";
import { makeTransport } from "../bench/ledger-transport";
import { measure } from "../bench/measure";
import { serveLedger } from "../bench/serve";
import { seedBenchOrg } from "./support/bench-org";
import { BENCH_QUERY } from "./support/bench-org-events";
import { Harness } from "./support/harness";

const SCALE = { events: 400, people: 40, asks: 30 };
const TOOL_COUNT = 6;

it.live(Harness, 300_000)("ledger mcp budgets", (it) => {
  it.effect("every MCP read fits its token budget on a seeded org", () =>
    Effect.gen(function* () {
      const { key } = yield* seedBenchOrg(SCALE);
      const send = makeTransport(yield* serveLedger, { key });
      const listed = yield* send(
        "/mcp",
        { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
        { headers: { accept: "application/json, text/event-stream" } }
      );
      const tools = JSON.parse(listed.text).result.tools;
      expect(tools).toHaveLength(TOOL_COUNT);
      const budgeted = ledgerReads(
        yield* benchContext(send, BENCH_QUERY)
      ).filter((read) => read.tokenBudget !== undefined);
      const measured = yield* Effect.forEach(budgeted, (read) =>
        measure(send, read, { runs: 1, warmup: 0 })
      );
      expect(
        measured.map(({ name, tokens, tokenBudget }) => [
          name,
          tokens <= (tokenBudget ?? 0),
        ])
      ).toEqual(budgeted.map(({ name }) => [name, true]));
      expect(
        measured.find(({ name }) => name === "mcp tools/list")?.tokens
      ).toBeLessThanOrEqual(TOOLS_LIST_TOKENS);
    }).pipe(Effect.scoped)
  );
});
