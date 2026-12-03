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
import { API_PATH, SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import {
  MCP_SERVER_ICONS,
  MCP_SERVER_NAME,
} from "@avazal/schema/public/mcp-config";
import {
  asToolMentions,
  mcpTools,
  operationCall,
  type ToolDefinition,
} from "@avazal/schema/public/mcp-tool-schema";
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
import { Either, Schema } from "effect";
import { MCP_PROMPTS } from "./mcp-prompts";
import {
  parseUri,
  resourceTemplates,
  uriOf,
  uriTemplateOf,
} from "./mcp-resources";

export type Rpc = (path: string, body: unknown) => Promise<Response>;

type McpIdentity = Me["identity"];

export const TOOLSETS = ["workflow", "operations"] as const;
export type ToolsetName = (typeof TOOLSETS)[number];

const SERVER_INFO = {
  name: MCP_SERVER_NAME,
  title: "Avazal",
  version: "1.0.0",
  icons: MCP_SERVER_ICONS,
  websiteUrl: SITE_ORIGIN,
};
const JSON_MIME = "application/json";
const TOOLSET_INSTRUCTIONS: Readonly<Record<ToolsetName, string>> = {
  workflow:
    "Each tool covers one job and picks the Avazal API operation it runs with its action or type field. Calls act as the member who created the API key, limited to the key's scopes.",
  operations: `Each tool is one call to the Avazal API (POST ${API_PATH}/<concept>.<verb>) and acts as the member who created the API key, limited to the key's scopes.`,
};
const INSTRUCTIONS = [
  "Avazal is a shared workspace for messages (Slack chat and email), tasks (Slack Lists and Linear), documents (Avazal docs and Slack canvases), calendar events, people and automations. Slack, Gmail, Linear, GitHub and Google Calendar are sources behind those concepts.",
  "Start with search_query to find anything by keyword, or conversations_list, tasks_list and documents_list to browse. Every object has one id, such as chcv_x (a channel), chcv_x@<ts> (a message), mthr_ (an email thread), chcv_x/<file>/<item> (a list item), ENG-123 (a Linear issue) or doc_, and a url that opens it.",
  "List tools return items and nextCursor. Pass nextCursor back as cursor for the next page; null means the last page.",
  "When someone pastes a link (a Slack message, thread, List or canvas, a Linear issue or an avazal.com link), call search_resolve, then read what it points to by its id.",
  "Records are also readable as resources: avazal://<concept>/{id}, for example avazal://tasks/{id} or avazal://documents/{id}.",
  "Tools marked destructive reach people or systems outside Avazal (such as messages_create without draft, and messages_send) and act immediately; confirm with the user first.",
  "In a run Avazal handed to you, save pages, screenshots, reports and files you make with documents_save, finish with runs_update, and call runs_ask with an action before any destructive tool.",
  `Guides, scopes and every tool are documented at ${DOCS_URL}.`,
];

const identityInstructions = (identity: NonNullable<McpIdentity>) => [
  `You post as ${identity.name} (@${identity.handle}). People prompt you by writing @${identity.handle} in Slack; call inbox_next to wait for prompts and reply with messages_create, passing the prompt's thread.`,
  identity.instructions,
];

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

const textResult = (isError: boolean, text: string) => ({
  isError,
  content: [{ type: "text" as const, text }],
});

const operationResult = async (tool: PublicOperation, response: Response) => {
  const text = await toolText(response);
  const parsed: unknown = JSON.parse(text);
  return {
    ...textResult(!response.ok, text),
    ...(response.ok && tool.outputSchema !== undefined && isObject(parsed)
      ? { structuredContent: parsed }
      : {}),
  };
};

/* Workflow tools answer in text only; errors name the tool and action to call instead of the operation. */
const workflowResult = async (response: Response) => {
  const text = await toolText(response);
  return textResult(!response.ok, response.ok ? text : asToolMentions(text));
};

const describeOperation = (tool: PublicOperation) => ({
  name: tool.name,
  title: tool.title,
  description: tool.description,
  inputSchema: tool.inputSchema,
  ...(tool.outputSchema === undefined
    ? {}
    : { outputSchema: tool.outputSchema }),
  annotations: { title: tool.title, ...toolHints(tool.risk, tool.askFirst) },
});

const DEFAULT_HINTS: Readonly<Record<string, boolean>> = {
  readOnlyHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

/* MCP clients assume the default for an absent hint, so only the hints that differ are sent, and destructiveHint always is. */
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

type Args = Readonly<Record<string, unknown>>;

interface Toolset {
  readonly call: (name: string, args: Args) => Promise<unknown>;
  readonly list: () => readonly object[];
  readonly mention: (text: string) => string;
}

const byName = <A extends { readonly name: string }>(items: readonly A[]) =>
  new Map(items.map((item) => [item.name, item]));

const toolsetFor = (
  name: ToolsetName,
  rpc: Rpc,
  scopes: readonly AgentScope[]
): Toolset => {
  if (name === "operations") {
    const tools = byName(agentTools(scopes));
    return {
      list: () => [...tools.values()].map(describeOperation),
      mention: (text) => text,
      call: async (toolName, args) => {
        const tool = tools.get(toolName);
        if (tool === undefined) {
          throw missing(`Tool ${toolName}`);
        }
        return await operationResult(tool, await rpc(tool.path, args));
      },
    };
  }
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

/* One server per request: the key's scopes decide which tools, resources and prompts exist, and nothing outlives the call. */
export const makeMcpServer = (
  rpc: Rpc,
  scopes: readonly AgentScope[],
  identity: McpIdentity,
  toolsetName: ToolsetName = "workflow"
) => {
  const toolset = toolsetFor(toolsetName, rpc, scopes);
  const templates = resourceTemplates(agentTools(scopes));
  const prompts = MCP_PROMPTS.filter((prompt) => grants(scopes, prompt.scope));
  const promptsByName = byName(prompts);
  const listsDocuments = templates.some((entry) => entry.kind === "documents");

  const server = new Server(SERVER_INFO, {
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false },
    },
    instructions: toolset.mention(
      [
        TOOLSET_INSTRUCTIONS[toolsetName],
        ...INSTRUCTIONS,
        ...(identity === null ? [] : identityInstructions(identity)),
      ]
        .filter((line) => line !== "")
        .join("\n")
    ),
  });

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: toolset.list(),
  }));

  server.setRequestHandler(
    CallToolRequestSchema,
    async ({ params }) =>
      (await toolset.call(params.name, params.arguments ?? {})) as never
  );

  server.setRequestHandler(ListResourceTemplatesRequestSchema, () => ({
    resourceTemplates: templates.map((template) => ({
      uriTemplate: uriTemplateOf(template),
      name: template.kind,
      title: template.title,
      description: toolset.mention(template.description),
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
          content: {
            type: "text" as const,
            text: toolset.mention(prompt.text(args)),
          },
        },
      ],
    };
  });

  return server;
};
