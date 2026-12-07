import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { Protocol } from "@modelcontextprotocol/sdk/shared/protocol.js";
import {
  CallToolRequestParamsSchema,
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";
import type { Toolset } from "./mcp-toolset";

const AnyToolCall = CallToolRequestSchema.omit({ params: true }).loose();

const toolCallOf = (params: unknown) => {
  const parsed = CallToolRequestParamsSchema.safeParse(params);
  if (!parsed.success) {
    throw new McpError(
      ErrorCode.InvalidParams,
      "Pass the tool name as a string and its arguments as an object"
    );
  }
  return parsed.data;
};

export const registerTools = (server: Server, toolset: Toolset) => {
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: toolset.list(),
  }));

  Protocol.prototype.setRequestHandler.call(
    server,
    AnyToolCall,
    async ({ params }: Readonly<Record<string, unknown>>) => {
      const call = toolCallOf(params);
      return (await toolset.call(call.name, call.arguments ?? {})) as never;
    }
  );
};
