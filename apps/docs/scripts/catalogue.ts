import { scopeLabel } from "@avazal/schema/agents/agent-scopes";
import {
  agentOperations,
  operationName,
  type PublicOperation,
  publicOperations,
} from "@avazal/schema/public/catalog";
import { operationOf } from "@avazal/schema/public/endpoints";
import {
  allMcpTools,
  mentionOf,
  type ResolvedAction,
  type ToolDefinition,
  toolCallOf,
} from "@avazal/schema/public/mcp-tool-schema";
import { RISK_LEVELS } from "@avazal/schema/public/risk";
import { MCP_PROMPTS } from "@avazal/server/public/mcp/mcp-prompts";
import {
  resourceTemplates,
  uriTemplateOf,
} from "@avazal/server/public/mcp/mcp-resources";
import { Option } from "effect";
import { code, GENERATED, snippet, table } from "./markdown";

const operationLink = (operation: PublicOperation) =>
  `[${code(operationOf(operation.path))}](/api-reference/overview)`;

const scopeOf = ({ scope }: PublicOperation) =>
  scope === null ? "Any key" : code(scopeLabel(scope));

const notesOf = (operation: PublicOperation) =>
  [
    operation.paginated ? "Paged" : undefined,
    operation.askFirst ? "Runs only, after approval" : undefined,
    operation.askFirstWhen === null
      ? undefined
      : `With ${code(operation.askFirstWhen)}, runs only after approval`,
  ]
    .filter(Boolean)
    .join(", ");

const actionRow = ({ name, action, operation }: ResolvedAction) => [
  code(name),
  action.description,
  operationLink(operation),
  scopeOf(operation),
  RISK_LEVELS[operation.risk].label,
  notesOf(operation),
];

const toolSection = (tool: ToolDefinition) => {
  const key = tool.actions[0]?.tool.key ?? "action";
  const fallback = tool.actions[0]?.tool.default;
  return [
    `### ${code(tool.name)}`,
    `${tool.description}${fallback === undefined ? "" : ` Without ${code(key)} it runs ${code(fallback)}.`}`,
    table(
      [code(key), "What it does", "Operation", "Scope", "Risk", "Notes"],
      tool.actions.map(actionRow)
    ),
  ].join("\n\n");
};

const toolOf = (operation: string) =>
  Option.match(toolCallOf(operation), {
    onNone: () => "API only",
    onSome: (entry) => code(mentionOf(entry)),
  });

export const resourcesSnippet = () =>
  snippet(
    table(
      ["URI template", "Reads with", "What it returns"],
      resourceTemplates(agentOperations()).map((template) => [
        code(uriTemplateOf(template)),
        toolOf(operationName(template.path)),
        template.title,
      ])
    )
  );

export const promptsSnippet = () =>
  snippet(
    table(
      ["Prompt", "What it does", "Arguments", "Scope"],
      MCP_PROMPTS.map((prompt) => [
        code(prompt.name),
        prompt.description,
        prompt.arguments.length === 0
          ? "None"
          : prompt.arguments
              .map(
                (arg) => `${code(arg.name)}${arg.required ? "" : " (optional)"}`
              )
              .join(", "),
        code(prompt.scope),
      ])
    )
  );

const operationsByKey = () =>
  new Map(
    publicOperations().map((operation) => [
      operationOf(operation.path),
      operation,
    ])
  );

/* The MCP tool and action behind each operation a guide names, in the guide's order. */
export const guideToolsSnippet = (mentioned: readonly string[]) => {
  const operations = operationsByKey();
  return snippet(
    table(
      ["Operation", "MCP tool"],
      mentioned.flatMap((key) => {
        const operation = operations.get(key);
        return operation === undefined
          ? []
          : [[code(key), toolOf(operation.name)]];
      })
    )
  );
};

const personOnly = () =>
  publicOperations()
    .filter((operation) => operation.personOnly)
    .map(
      (operation) =>
        `- ${code(`POST ${operation.path}`)}: ${operation.title}. ${operation.description.split("\n\n")[0] ?? ""}`
    );

export const toolCatalogue = () =>
  [
    "---",
    "title: Tool catalogue",
    "description: Every MCP tool and its actions, with the operation, scope and risk of each, plus resources and prompts.",
    "icon: wrench",
    "---",
    "",
    'import Prompts from "/snippets/prompts.mdx";',
    'import Resources from "/snippets/resources.mdx";',
    'import Risks from "/snippets/risks.mdx";',
    "",
    GENERATED,
    "",
    `The MCP server has ${allMcpTools().length} tools, one per job. Each picks an API operation with its ${code("action")} or ${code("type")} field and takes that operation's input, so ${code('search {"type": "task", "assignee": "me"}')} calls ${code("tasks.list")}. A key only sees the tools and actions its scopes allow, so ${code("tools/list")} on a read-only key never shows an action that writes.`,
    "",
    "Risk says what a call can change. See [Authentication and scopes](/authentication#risk) for how each level behaves. A tool is marked with the highest risk among the actions the key can use.",
    "",
    "<Risks />",
    "",
    "## Tools",
    "",
    allMcpTools().map(toolSection).join("\n\n"),
    "",
    "## One tool per operation",
    "",
    `Add ${code("?tools=operations")} to the MCP URL for the older shape: one tool per operation, named ${code("<resource>_<action>")}, with input and output schemas. It returns the same results and is kept for comparison.`,
    "",
    "## Resources",
    "",
    "Records with a stable address can also be read as MCP resources. The template's parameters are the operation's required inputs, in order. `resources/list` returns your documents, a page at a time.",
    "",
    "<Resources />",
    "",
    "## Prompts",
    "",
    "Prompts are ready-made tasks an MCP client can offer in its prompt menu. Each only appears when the key has its scope.",
    "",
    "<Prompts />",
    "",
    "## API only",
    "",
    "These operations are for people, not agents. They are in the [API reference](/api-reference/overview) but no tool reaches them, and an agent key can't call them.",
    "",
    ...personOnly(),
    "",
  ].join("\n");
