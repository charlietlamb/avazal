import { type AgentScope, grants } from "@avazal/schema/agents/agent-scopes";
import {
  PUBLIC_OPERATIONS,
  type PublicOperation,
} from "@avazal/schema/public/catalog";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

type WebHandler = (request: Request) => Promise<Response>;

const SERVER_INFO = { name: "avazal", title: "Avazal", version: "1.0.0" };
const FORWARDED_HEADERS = ["authorization", "x-api-key"] as const;
const INSTRUCTIONS = [
  "Avazal is a shared inbox for mail, Slack-style chat, calendar, contacts and documents.",
  "Each tool is one call to the Avazal API (POST /v1/<resource>.<action>) and acts as the member who created the API key, limited to the key's scopes.",
  "Start with search_query to find anything by keyword, or threads_list, conversations_list and documents_list to browse. Ids carry a prefix such as mthr_, chcv_ or doc_.",
  "Writes that reach other people (threads_reply, drafts_send, messages_send) send immediately; confirm with the user first.",
].join("\n");

const unauthorized = () =>
  Response.json(
    {
      jsonrpc: "2.0",
      error: { code: -32_001, message: "Send an Avazal API key" },
      id: null,
    },
    {
      status: 401,
      headers: { "WWW-Authenticate": 'Bearer realm="avazal"' },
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

const toolResult = async (response: Response) => {
  const text = await response.text();
  const parsed: unknown = text === "" ? null : JSON.parse(text);
  const structured =
    parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  return {
    isError: !response.ok,
    content: [{ type: "text" as const, text: text === "" ? "null" : text }],
    ...(response.ok && structured !== undefined
      ? { structuredContent: structured }
      : {}),
  };
};

const describe = (tool: PublicOperation) => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  inputSchema: tool.inputSchema as { type: "object" },
  annotations: {
    title: tool.title,
    readOnlyHint: tool.readOnly,
    openWorldHint: false,
  },
});

const makeServer = (
  call: (tool: PublicOperation, args: unknown) => Promise<Response>,
  tools: readonly PublicOperation[]
) => {
  const server = new Server(SERVER_INFO, {
    capabilities: { tools: {} },
    instructions: INSTRUCTIONS,
  });
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tools.map(describe),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const tool = byName.get(params.name);
    if (tool === undefined) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown tool ${params.name}` }],
      };
    }
    return await toolResult(await call(tool, params.arguments ?? {}));
  });
  return server;
};

const scopesOf = async (me: Response): Promise<readonly AgentScope[]> => {
  const body = (await me.json()) as { key: { scopes: AgentScope[] } };
  return body.key.scopes;
};

export const makeMcpHandler =
  (publicApi: WebHandler): WebHandler =>
  async (request) => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    const origin = new URL(request.url).origin;
    const headers = credentialHeaders(request);
    const call = (path: string, body: unknown) =>
      publicApi(
        new Request(`${origin}${path}`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        })
      );
    const me = await call("/v1/me.get", {});
    if (!me.ok) {
      return me.status === 401 ? unauthorized() : me;
    }
    const scopes = await scopesOf(me);
    const tools = PUBLIC_OPERATIONS.filter(
      (tool) => tool.scope === null || grants(scopes, tool.scope)
    );
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    const server = makeServer((tool, args) => call(tool.path, args), tools);
    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
