import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  type CallToolResult,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import { JSON_MIME, mcpCatalog } from "./mcp-catalog";

type WebHandler = (request: Request) => Promise<Response>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const makeMcpHandler = (api: WebHandler): WebHandler => {
  const operations = mcpCatalog();
  const tools = [...operations.values()].map(({ tool }) => tool);

  return async (request) => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }

    const server = new Server(
      { name: "avazal-ledger-spike", version: "0.0.0" },
      { capabilities: { tools: {} } }
    );
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
    server.setRequestHandler(
      CallToolRequestSchema,
      async ({ params }): Promise<CallToolResult> => {
        const operation = operations.get(params.name);
        if (operation === undefined) {
          throw new McpError(
            ErrorCode.InvalidParams,
            `Unknown tool: ${params.name}`
          );
        }

        const args = params.arguments ?? {};
        const path = operation.pathFor(args);
        if (path === undefined) {
          return {
            content: [
              {
                type: "text",
                text: "Choose an op listed in the tool input schema.",
              },
            ],
            isError: true,
          };
        }

        const response = await api(
          new Request(new URL(path, request.url), {
            method: "POST",
            headers: { "content-type": JSON_MIME },
            body: JSON.stringify(args),
            signal: request.signal,
          })
        );
        const text = await response.text();
        const content = [
          { type: "text" as const, text: text || `HTTP ${response.status}` },
        ];
        if (!response.ok) {
          return { content, isError: true };
        }

        const value: unknown = JSON.parse(text);
        if (!isObject(value)) {
          throw new McpError(
            ErrorCode.InternalError,
            "Expected a JSON object from the ledger API"
          );
        }
        return { content, structuredContent: value };
      }
    );

    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
};
