import { STATUS_CODES } from "node:http";
import {
  type AgentScope,
  allows,
  grants,
} from "@avazal/schema/agents/agent-scopes";
import {
  agentOperations,
  type PublicOperation,
} from "@avazal/schema/public/catalog";
import { DOCS_URL } from "@avazal/schema/public/docs";
import { PublicDocument } from "@avazal/schema/public/documents";
import { API_PATH } from "@avazal/schema/public/endpoints";
import { MCP_SERVER_NAME } from "@avazal/schema/public/mcp-config";
import type { Me } from "@avazal/schema/public/me";
import { Page } from "@avazal/schema/public/page";
import { toolHints } from "@avazal/schema/public/risk";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { Schema } from "effect";
import { MCP_PROMPTS } from "./mcp-prompts";
import {
  parseUri,
  resourceTemplates,
  uriOf,
  uriTemplateOf,
} from "./mcp-resources";

export type Rpc = (path: string, body: unknown) => Promise<Response>;

type McpIdentity = Me["identity"];

const SERVER_INFO = {
  name: MCP_SERVER_NAME,
  title: "Avazal",
  version: "1.0.0",
};
const JSON_MIME = "application/json";
const INSTRUCTIONS = [
  "Avazal is a shared workspace for messages (Slack chat and email), tasks (Slack Lists and Linear), documents (Avazal docs and Slack canvases), calendar events, people and automations. Slack, Gmail, Linear, GitHub and Google Calendar are sources behind those concepts.",
  `Each tool is one call to the Avazal API (POST ${API_PATH}/<concept>.<verb>) and acts as the member who created the API key, limited to the key's scopes.`,
  "Start with search_query to find anything by keyword, or conversations_list, tasks_list and documents_list to browse. Every object has one id, such as chcv_x (a channel), chcv_x@<ts> (a message), mthr_ (an email thread), chcv_x/<file>/<item> (a list item), ENG-123 (a Linear issue) or doc_, and a url that opens it.",
  "List tools return items and nextCursor. Pass nextCursor back as cursor for the next page; null means the last page.",
  "When someone pastes a link (a Slack message, thread, List or canvas, a Linear issue or an avazal.com link), call search_resolve, then read what it points to with the concept's get tool.",
  "Records are also readable as resources: avazal://<concept>/{id}, for example avazal://tasks/{id} or avazal://documents/{id}.",
  "Tools marked destructive reach people or systems outside Avazal (such as messages_create without draft, and messages_send) and act immediately; confirm with the user first.",
  "In a run Avazal handed to you, save pages, screenshots, reports and files you make with artifacts_create, finish with runs_update, and call runs_ask with an action before any destructive tool.",
  `Guides, scopes and every tool are documented at ${DOCS_URL}.`,
].join("\n");

const instructionsFor = (identity: McpIdentity) =>
  identity === null
    ? INSTRUCTIONS
    : [
        INSTRUCTIONS,
        `You post as ${identity.name} (@${identity.handle}). People prompt you by writing @${identity.handle} in Slack; call inbox_next to wait for prompts and reply with messages_create, passing the prompt's thread.`,
        identity.instructions,
      ]
        .filter((line) => line !== "")
        .join("\n");

const readJson = async (response: Response) => {
  const text = await response.text();
  return { text: text === "" ? "null" : text };
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const toolText = async (response: Response) => {
  const body = await response.text();
  if (body !== "" || response.ok) {
    return body === "" ? "null" : body;
  }
  return JSON.stringify({
    status: response.status,
    error: STATUS_CODES[response.status] ?? "Error",
  });
};

const toolResult = async (tool: PublicOperation, response: Response) => {
  const text = await toolText(response);
  const parsed: unknown = JSON.parse(text);
  return {
    isError: !response.ok,
    content: [{ type: "text" as const, text }],
    ...(response.ok && tool.outputSchema !== undefined && isObject(parsed)
      ? { structuredContent: parsed }
      : {}),
  };
};

const describeTool = (tool: PublicOperation) => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  inputSchema: tool.inputSchema,
  ...(tool.outputSchema === undefined
    ? {}
    : { outputSchema: tool.outputSchema }),
  annotations: { title: tool.title, ...toolHints(tool.risk, tool.askFirst) },
});

const missing = (what: string) =>
  new McpError(ErrorCode.InvalidParams, `${what} is not available to this key`);

const rpcFailure = async (response: Response) =>
  new McpError(
    response.status === 404 ? -32_002 : ErrorCode.InvalidRequest,
    `Avazal returned ${response.status}`,
    JSON.parse((await readJson(response)).text)
  );

const decodeDocumentPage = Schema.decodeUnknownPromise(Page(PublicDocument));

export const agentTools = (scopes: readonly AgentScope[]) =>
  agentOperations().filter(({ scope }) => allows(scopes, scope));

/* One server per request: the key's scopes decide which tools, resources and prompts exist, and nothing outlives the call. */
export const makeMcpServer = (
  rpc: Rpc,
  scopes: readonly AgentScope[],
  identity: McpIdentity
) => {
  const tools = agentTools(scopes);
  const templates = resourceTemplates(tools);
  const prompts = MCP_PROMPTS.filter((prompt) => grants(scopes, prompt.scope));
  const toolsByName = new Map(tools.map((tool) => [tool.name, tool]));
  const promptsByName = new Map(prompts.map((prompt) => [prompt.name, prompt]));
  const listsDocuments = templates.some((entry) => entry.kind === "documents");

  const server = new Server(SERVER_INFO, {
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false },
    },
    instructions: instructionsFor(identity),
  });

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tools.map(describeTool),
  }));

  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const tool = toolsByName.get(params.name);
    if (tool === undefined) {
      throw missing(`Tool ${params.name}`);
    }
    return await toolResult(tool, await rpc(tool.path, params.arguments ?? {}));
  });

  server.setRequestHandler(ListResourceTemplatesRequestSchema, () => ({
    resourceTemplates: templates.map((template) => ({
      uriTemplate: uriTemplateOf(template),
      name: template.kind,
      title: template.title,
      description: template.description,
      mimeType: JSON_MIME,
    })),
  }));

  server.setRequestHandler(ListResourcesRequestSchema, async ({ params }) => {
    if (!listsDocuments) {
      return { resources: [] };
    }
    const response = await rpc("/v1/documents.list", {
      cursor: params?.cursor,
    });
    if (!response.ok) {
      throw await rpcFailure(response);
    }
    const page = await decodeDocumentPage(await response.json());
    return {
      resources: page.items.map((node) => ({
        uri: uriOf("documents", node.id),
        name: node.title,
        mimeType: JSON_MIME,
      })),
      ...(page.nextCursor === null ? {} : { nextCursor: page.nextCursor }),
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
    const target = parseUri(params.uri, templates);
    if (target === undefined) {
      throw missing(`Resource ${params.uri}`);
    }
    const response = await rpc(target.template.path, target.args);
    if (!response.ok) {
      throw await rpcFailure(response);
    }
    const { text } = await readJson(response);
    return { contents: [{ uri: params.uri, mimeType: JSON_MIME, text }] };
  });

  server.setRequestHandler(ListPromptsRequestSchema, () => ({
    prompts: prompts.map(({ name, title, description, arguments: args }) => ({
      name,
      title,
      description,
      arguments: [...args],
    })),
  }));

  server.setRequestHandler(GetPromptRequestSchema, ({ params }) => {
    const prompt = promptsByName.get(params.name);
    if (prompt === undefined) {
      throw missing(`Prompt ${params.name}`);
    }
    const args = params.arguments ?? {};
    const absent = prompt.arguments.find(
      (arg) => arg.required && args[arg.name] === undefined
    );
    if (absent !== undefined) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Prompt ${prompt.name} needs ${absent.name}`
      );
    }
    return {
      description: prompt.description,
      messages: [
        {
          role: "user" as const,
          content: { type: "text" as const, text: prompt.text(args) },
        },
      ],
    };
  });

  return server;
};
