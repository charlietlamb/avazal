import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import type { McpPrompt } from "./mcp-prompt";
import type { McpResourceTemplate } from "./mcp-resources";
import type { Toolset } from "./mcp-toolset";
import { registerPrompts } from "./register-prompts";
import {
  noResources,
  type ResourceLister,
  registerResources,
} from "./register-resources";
import { registerTools } from "./register-tools";
import type { Rpc } from "./rpc";

export interface AgentMcpServerOptions {
  readonly info: ConstructorParameters<typeof Server>[0];
  readonly instructions: string;
  readonly listResources?: ResourceLister;
  readonly prompts: readonly McpPrompt[];
  readonly rpc: Rpc;
  readonly templates: readonly McpResourceTemplate[];
  readonly toolset: Toolset;
}

export const makeAgentMcpServer = ({
  info,
  instructions,
  listResources = noResources,
  prompts,
  rpc,
  templates,
  toolset,
}: AgentMcpServerOptions) => {
  const server = new Server(info, {
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false },
    },
    instructions: toolset.mention(instructions),
  });
  registerTools(server, toolset);
  registerResources(server, {
    rpc,
    templates,
    listResources,
    mention: toolset.mention,
  });
  registerPrompts(server, prompts, toolset.mention);
  return server;
};
