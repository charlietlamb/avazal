import type { BenchContext } from "./bench-context";
import { mcp, PROTOCOL, tool } from "./read-builders";
import { rpcReads, TARGET_MS } from "./reads-rpc";

export const TOOLS_LIST_TOKENS = 3000;

const mcpReads = ({ name, personId, query, workId, actor }: BenchContext) => [
  mcp("mcp initialize", "initialize", {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: "avazal-ledger-bench", version: "1.0.0" },
  }),
  mcp("mcp tools/list", "tools/list", {}, { tokenBudget: TOOLS_LIST_TOKENS }),
  tool("people_find", { name }),
  tool("timeline_get", { person: personId }, "timeline_get", {
    targetMs: TARGET_MS.timeline,
  }),
  tool("timeline_get", { actor }, "timeline_get actor"),
  tool("work_list", { limit: 25 }),
  tool("work_list", { limit: 100 }, "work_list limit 100"),
  tool("events_search", { query, limit: 25 }, "events_search", {
    targetMs: TARGET_MS.search,
  }),
  tool(
    "events_search",
    { limit: 100, format: "detailed" },
    "events_search limit 100 detailed"
  ),
  tool("inbox_list", { group: "needsYou" }),
  tool(
    "entities_get",
    { ref: { kind: "work", id: workId } },
    "entities_get work",
    { targetMs: TARGET_MS.work }
  ),
];

export const ledgerReads = (context: BenchContext) => [
  ...rpcReads(context),
  ...mcpReads(context),
];
