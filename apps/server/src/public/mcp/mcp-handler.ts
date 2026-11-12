import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { McpIdentity } from "./mcp-server";
import { makeMcpServer } from "./mcp-server";

type WebHandler = (request: Request) => Promise<Response>;

const FORWARDED_HEADERS = ["authorization", "x-api-key"] as const;

const jsonRpcError = (status: number, code: number, message: string) =>
  Response.json(
    { jsonrpc: "2.0", error: { code, message }, id: null },
    {
      status,
      headers:
        status === 401 ? { "WWW-Authenticate": 'Bearer realm="avazal"' } : {},
    }
  );

const credentialHeaders = (request: Request) => {
  const headers = new Headers({ "content-type": "application/json" });
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return headers;
};

/* Browsers always send Origin; a foreign one means a page is trying to reach the server through the user's network, so it is refused. */
const isForeignOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
};

interface MeBody {
  readonly identity: McpIdentity | null;
  readonly key: { readonly scopes: readonly AgentScope[] };
}

const agentOf = async (me: Response) => {
  const body = (await me.json()) as MeBody;
  return { scopes: body.key.scopes, identity: body.identity };
};

/* Stateless streamable HTTP: every POST carries the key, so there is no session to resume and no server-initiated stream to open with GET. */
export const makeMcpHandler =
  (publicApi: WebHandler): WebHandler =>
  async (request) => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    if (isForeignOrigin(request)) {
      return jsonRpcError(403, -32_000, "Origin not allowed");
    }
    const origin = new URL(request.url).origin;
    const headers = credentialHeaders(request);
    const rpc = (path: string, body: unknown) =>
      publicApi(
        new Request(`${origin}${path}`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        })
      );
    const me = await rpc("/v1/me.get", {});
    if (!me.ok) {
      return me.status === 401
        ? jsonRpcError(401, -32_001, "Send an Avazal API key")
        : me;
    }
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    const { identity, scopes } = await agentOf(me);
    const server = makeMcpServer(rpc, scopes, identity);
    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
