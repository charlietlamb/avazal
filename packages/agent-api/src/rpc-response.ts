import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";

export const readJson = async (response: Response) => {
  const text = await response.text();
  return { text: text === "" ? "null" : text };
};

export const rpcFailure = async (response: Response) =>
  new McpError(
    response.status === 404 ? -32_002 : ErrorCode.InvalidRequest,
    `Avazal returned ${response.status}`,
    JSON.parse((await readJson(response)).text)
  );
