import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

export const missing = (what: string) =>
  new McpError(ErrorCode.InvalidParams, `${what} is not available to this key`);
