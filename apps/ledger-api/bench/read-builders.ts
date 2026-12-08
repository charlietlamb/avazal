import { TOKEN_BUDGET } from "@avazal/ledger/api/budget";
import { operationNamed } from "@avazal/ledger/api/catalog";
import { Option } from "effect";
import type { Options } from "./ledger-transport";

export const PROTOCOL = "2025-11-25";
const MCP_HEADERS = {
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": PROTOCOL,
};

export interface LedgerRead {
  readonly body: object;
  readonly name: string;
  readonly options: Options;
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

interface Extras {
  readonly session?: boolean;
  readonly targetMs?: number;
}

export const rpc = (
  operation: string,
  body: object,
  label = operation,
  { session, targetMs }: Extras = {}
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
    options: { session },
    targetMs,
    payloadOf: (text) => (parsed(text) === undefined ? undefined : text),
  };
};

const rpcResult = (text: string) => {
  const result = parsed(text)?.result;
  return result === undefined ? undefined : JSON.stringify(result);
};

export const mcp = (
  name: string,
  method: string,
  params: object,
  extra: Partial<LedgerRead> = {}
): LedgerRead => ({
  name,
  path: "/mcp",
  options: { headers: MCP_HEADERS },
  body: { jsonrpc: "2.0", id: 1, method, params },
  payloadOf: rpcResult,
  ...extra,
});

export const tool = (
  name: string,
  args: object,
  label = name,
  { targetMs }: Extras = {}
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
