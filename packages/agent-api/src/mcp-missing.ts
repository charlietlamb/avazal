import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

export const missing = (what: string) =>
  new McpError(ErrorCode.InvalidParams, `${what} is not available to this key`);

export const unknown = (what: string) =>
  new McpError(ErrorCode.InvalidParams, `Unknown ${what}`);
