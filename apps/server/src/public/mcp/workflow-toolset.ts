import { byName } from "@avazal/agent-api/by-name";
import { missing } from "@avazal/agent-api/mcp-missing";
import type { Toolset } from "@avazal/agent-api/mcp-toolset";
import { toolHints } from "@avazal/agent-api/risk";
import type { Rpc } from "@avazal/agent-api/rpc";
import { textResult, toolText } from "@avazal/agent-api/tool-result";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  asToolMentions,
  mcpTools,
  operationCall,
  type ToolDefinition,
} from "@avazal/schema/public/mcp-tool-schema";
import { Either } from "effect";

const DEFAULT_HINTS: Readonly<Record<string, boolean>> = {
  readOnlyHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

const changedHints = (hints: Readonly<Record<string, boolean>>) =>
  Object.fromEntries(
    Object.entries(hints).filter(
      ([name, value]) => DEFAULT_HINTS[name] !== value
    )
  );

export const describeWorkflowTool = (tool: ToolDefinition) => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  inputSchema: tool.inputSchema,
  annotations: changedHints(toolHints(tool.risk, tool.askFirst)),
});

const workflowResult = async (response: Response) => {
  const text = await toolText(response);
  return textResult(!response.ok, response.ok ? text : asToolMentions(text));
};

export const workflowToolset = (
  scopes: readonly AgentScope[],
  rpc: Rpc
): Toolset => {
  const tools = byName(mcpTools(scopes));
  return {
    list: () => [...tools.values()].map(describeWorkflowTool),
    mention: asToolMentions,
    call: async (toolName, args) => {
      const tool = tools.get(toolName);
      if (tool === undefined) {
        throw missing(`Tool ${toolName}`);
      }
      return await Either.match(operationCall(tool, args), {
        onLeft: (message) => Promise.resolve(textResult(true, message)),
        onRight: async ({ operation, input }) =>
          await workflowResult(await rpc(operation.path, input)),
      });
    },
  };
};
