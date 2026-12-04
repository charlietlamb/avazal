import { makeAgentMcpServer } from "@avazal/agent-api/make-agent-mcp-server";
import { resourceTemplates } from "@avazal/agent-api/mcp-resources";
import { operationsToolset } from "@avazal/agent-api/operations-toolset";
import type { Rpc } from "@avazal/agent-api/rpc";
import {
  type AgentScope,
  allows,
  grants,
} from "@avazal/schema/agents/agent-scopes";
import { agentOperations } from "@avazal/schema/public/catalog";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import {
  MCP_SERVER_ICONS,
  MCP_SERVER_NAME,
} from "@avazal/schema/public/mcp-config";
import type { Me } from "@avazal/schema/public/me";
import { listDocumentResources } from "./document-resources";
import { instructionsFor } from "./mcp-instructions";
import { MCP_PROMPTS } from "./mcp-prompts";
import type { ToolsetName } from "./toolset-name";
import { workflowToolset } from "./workflow-toolset";

const SERVER_INFO = {
  name: MCP_SERVER_NAME,
  title: "Avazal",
  version: "1.0.0",
  icons: MCP_SERVER_ICONS,
  websiteUrl: SITE_ORIGIN,
};

export const agentTools = (scopes: readonly AgentScope[]) =>
  agentOperations().filter(({ scope }) => allows(scopes, scope));

const toolsetFor = (
  name: ToolsetName,
  rpc: Rpc,
  scopes: readonly AgentScope[]
) =>
  name === "operations"
    ? operationsToolset(agentTools(scopes), rpc)
    : workflowToolset(scopes, rpc);

export const makeMcpServer = (
  rpc: Rpc,
  scopes: readonly AgentScope[],
  identity: Me["identity"],
  toolsetName: ToolsetName = "workflow"
) => {
  const templates = resourceTemplates(agentTools(scopes));
  return makeAgentMcpServer({
    rpc,
    templates,
    info: SERVER_INFO,
    instructions: instructionsFor(toolsetName, identity),
    toolset: toolsetFor(toolsetName, rpc, scopes),
    prompts: MCP_PROMPTS.filter((prompt) => grants(scopes, prompt.scope)),
    listResources: templates.some((entry) => entry.kind === "documents")
      ? listDocumentResources(rpc)
      : undefined,
  });
};
