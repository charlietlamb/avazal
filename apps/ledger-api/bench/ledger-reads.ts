import { TOKEN_BUDGET } from "@avazal/ledger/api/budget";
import { operationNamed } from "@avazal/ledger/api/catalog";
import { Option } from "effect";

const PROTOCOL = "2025-11-25";
const MCP_HEADERS = {
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": PROTOCOL,
};
export const TOOLS_LIST_TOKENS = 3000;
const TARGET_MS = { prefix: 20, timeline: 20, work: 50, search: 200 };

export interface BenchContext {
  readonly name: string;
  readonly personId: string;
  readonly query: string;
  readonly workId: string;
}

export interface LedgerRead {
  readonly body: object;
  readonly headers?: Record<string, string>;
  readonly name: string;
  readonly path: string;
  readonly payloadOf: (text: string) => string | undefined;
  readonly targetMs?: number;
  readonly tokenBudget?: number;
}

const parsed = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
};

const rpc = (
  operation: string,
  body: object,
  label = operation,
  targetMs?: number
): LedgerRead => {
  const risk = Option.map(
    operationNamed(operation.replace(".", "_")),
    (found) => found.risk
  );
  if (!Option.contains(risk, "read")) {
    throw new Error(`${operation} is not a read`);
  }
  return {
    name: label,
    path: `/v1/${operation}`,
    body,
    targetMs,
    payloadOf: (text) => (parsed(text) === undefined ? undefined : text),
  };
};

const rpcResult = (text: string) => {
  const result = parsed(text)?.result;
  return result === undefined ? undefined : JSON.stringify(result);
};

const mcp = (
  name: string,
  method: string,
  params: object,
  extra: Partial<LedgerRead> = {}
): LedgerRead => ({
  name,
  path: "/mcp",
  headers: MCP_HEADERS,
  body: { jsonrpc: "2.0", id: 1, method, params },
  payloadOf: rpcResult,
  ...extra,
});

const tool = (
  name: string,
  args: object,
  label = name,
  targetMs?: number
): LedgerRead =>
  mcp(
    `mcp ${label}`,
    "tools/call",
    { name, arguments: args },
    {
      targetMs,
      tokenBudget: TOKEN_BUDGET,
      payloadOf: (text) => {
        const result = parsed(text)?.result;
        return result?.isError === false
          ? result.content?.[0]?.text
          : undefined;
      },
    }
  );

export const ledgerReads = ({
  name,
  personId,
  query,
  workId,
}: BenchContext): readonly LedgerRead[] => [
  rpc("events.search", { limit: 25 }, "events.search browse"),
  rpc(
    "events.search",
    { format: "preview", limit: 100 },
    "events.search Log page 100"
  ),
  rpc(
    "events.search",
    { query, limit: 25 },
    "events.search query",
    TARGET_MS.search
  ),
  rpc(
    "events.search",
    { typePrefix: "github.deployment.", limit: 25 },
    "events.search typePrefix",
    TARGET_MS.prefix
  ),
  rpc("work.list", { limit: 25 }),
  rpc("work.get", { ref: workId }, "work.get", TARGET_MS.work),
  rpc(
    "entities.get",
    { ref: { kind: "work", id: workId } },
    "entities.get work",
    TARGET_MS.work
  ),
  rpc("timeline.get", { person: personId }, "timeline.get", TARGET_MS.timeline),
  rpc("people.find", { name }),
  rpc("inbox.list", { group: "needsYou" }),
  mcp("mcp initialize", "initialize", {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: "avazal-ledger-bench", version: "1.0.0" },
  }),
  mcp("mcp tools/list", "tools/list", {}, { tokenBudget: TOOLS_LIST_TOKENS }),
  tool("people_find", { name }),
  tool(
    "timeline_get",
    { person: personId },
    "timeline_get",
    TARGET_MS.timeline
  ),
  tool("work_list", { limit: 25 }),
  tool("work_list", { limit: 100 }, "work_list limit 100"),
  tool(
    "events_search",
    { query, limit: 25 },
    "events_search",
    TARGET_MS.search
  ),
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
    TARGET_MS.work
  ),
];
