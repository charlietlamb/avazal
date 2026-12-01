import { scopeLabel } from "@avazal/schema/agents/agent-scopes";
import {
  agentOperations,
  operationName,
  type PublicOperation,
  publicOperations,
} from "@avazal/schema/public/catalog";
import { operationPath } from "@avazal/schema/public/endpoints";
import { RISK_LEVELS } from "@avazal/schema/public/risk";
import { MCP_PROMPTS } from "@avazal/server/public/mcp/mcp-prompts";
import {
  resourceTemplates,
  uriTemplateOf,
} from "@avazal/server/public/mcp/mcp-resources";
import { code, GENERATED, snippet, table } from "./markdown";
import type { Spec } from "./spec";

const EXAMPLE_OPERATION = "conversations.list";
const EXAMPLE_TOOL = operationName(operationPath(EXAMPLE_OPERATION));

const tagOf = (spec: Spec, operation: PublicOperation) =>
  spec.paths[operation.path]?.post?.tags?.[0] ?? "other";

const CAPITAL = /[A-Z]/g;

const titled = (tag: string) => {
  const words = tag.replace(CAPITAL, (letter) => ` ${letter.toLowerCase()}`);
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const scopeOf = ({ scope }: PublicOperation) =>
  scope === null ? "Any key" : code(scopeLabel(scope));

const notesOf = (operation: PublicOperation) =>
  [
    operation.paginated ? "Paged" : undefined,
    operation.askFirst ? "Runs only, after approval" : undefined,
    operation.askFirstWhen === null
      ? undefined
      : `With ${code(operation.askFirstWhen)}, runs only after approval`,
    operation.resource === null ? undefined : "Also a resource",
  ]
    .filter(Boolean)
    .join(", ");

const toolRow = (operation: PublicOperation) => [
  code(operation.name),
  operation.title,
  scopeOf(operation),
  RISK_LEVELS[operation.risk].label,
  notesOf(operation),
];

const byTag = (spec: Spec, operations: readonly PublicOperation[]) => {
  const groups = new Map<string, PublicOperation[]>();
  for (const operation of operations) {
    const tag = tagOf(spec, operation);
    groups.set(tag, [...(groups.get(tag) ?? []), operation]);
  }
  return [...groups];
};

const toolSections = (spec: Spec) =>
  byTag(spec, agentOperations()).map(([tag, operations]) =>
    [
      `### ${titled(tag)}`,
      table(
        ["Tool", "What it does", "Scope", "Risk", "Notes"],
        operations.map(toolRow)
      ),
    ].join("\n\n")
  );

export const resourcesSnippet = () =>
  snippet(
    table(
      ["URI template", "Reads with", "What it returns"],
      resourceTemplates(agentOperations()).map((template) => [
        code(uriTemplateOf(template)),
        code(operationName(template.path)),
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

const personOnly = () =>
  publicOperations()
    .filter((operation) => operation.personOnly)
    .map(
      (operation) =>
        `- ${code(`POST ${operation.path}`)}: ${operation.title}. ${operation.description.split("\n\n")[0] ?? ""}`
    );

export const toolCatalogue = (spec: Spec) =>
  [
    "---",
    "title: Tool catalogue",
    "description: Every MCP tool, resource and prompt, with the scope it needs and its risk.",
    "---",
    "",
    'import Prompts from "/snippets/prompts.mdx";',
    'import Resources from "/snippets/resources.mdx";',
    'import Risks from "/snippets/risks.mdx";',
    "",
    GENERATED,
    "",
    `Each tool is one API operation: ${code(EXAMPLE_TOOL)} is ${code(`POST ${operationPath(EXAMPLE_OPERATION)}`)}, with the same input and output. A key only sees the tools its scopes allow, so \`tools/list\` on a read-only key never shows a tool that writes.`,
    "",
    "Risk says what a call can change. See [Authentication and scopes](/authentication#risk) for how each level behaves.",
    "",
    "<Risks />",
    "",
    "## Tools",
    "",
    toolSections(spec).join("\n\n"),
    "",
    "## Resources",
    "",
    "Records with a stable address can also be read as MCP resources. The template's parameters are the tool's required inputs, in order. `resources/list` returns your documents, a page at a time.",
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
    "These operations are for people, not agents. They are in the [API reference](/api-reference/overview) but are never MCP tools, and an agent key can't call them.",
    "",
    ...personOnly(),
    "",
  ].join("\n");
