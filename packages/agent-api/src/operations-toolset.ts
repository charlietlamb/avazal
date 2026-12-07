import type { ApiOperation } from "./api-operation";
import { byName } from "./by-name";
import { missing, unknown } from "./mcp-missing";
import type { Toolset } from "./mcp-toolset";
import { toolHints } from "./risk";
import type { Rpc } from "./rpc";
import { textResult, toolText } from "./tool-result";

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const operationResult = async (
  tool: ApiOperation<unknown>,
  response: Response
) => {
  const text = await toolText(response);
  const parsed: unknown = JSON.parse(text);
  return {
    ...textResult(!response.ok, text),
    ...(response.ok && tool.outputSchema !== undefined && isObject(parsed)
      ? { structuredContent: parsed }
      : {}),
  };
};

const describeOperation = (tool: ApiOperation<unknown>) => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  inputSchema: tool.inputSchema,
  ...(tool.outputSchema === undefined
    ? {}
    : { outputSchema: tool.outputSchema }),
  annotations: { title: tool.title, ...toolHints(tool.risk, tool.askFirst) },
});

export const operationsToolset = <Scope>(
  operations: readonly ApiOperation<Scope>[],
  rpc: Rpc,
  allows: (operation: ApiOperation<Scope>) => boolean = () => true
): Toolset => {
  const tools = byName(operations);
  return {
    list: () => operations.filter(allows).map(describeOperation),
    mention: (text) => text,
    call: async (toolName, args) => {
      const tool = tools.get(toolName);
      if (tool === undefined) {
        throw unknown(`tool ${toolName}`);
      }
      if (!allows(tool)) {
        throw missing(`Tool ${toolName}`);
      }
      return await operationResult(tool, await rpc(tool.path, args));
    },
  };
};
