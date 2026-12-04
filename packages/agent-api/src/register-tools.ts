import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import type { Toolset } from "./mcp-toolset";

export const registerTools = (server: Server, toolset: Toolset) => {
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: toolset.list(),
  }));

  server.setRequestHandler(
    CallToolRequestSchema,
    async ({ params }) =>
      (await toolset.call(params.name, params.arguments ?? {})) as never
  );
};
