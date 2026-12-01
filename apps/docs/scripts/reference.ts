import { join } from "node:path";
import {
  agentOperations,
  type PublicOperation,
  publicOperations,
} from "@avazal/schema/public/catalog";
import { PublicApi } from "@avazal/schema/public/public-api";
import { MCP_PROMPTS } from "@avazal/server/public/mcp/mcp-prompts";
import {
  resourceTemplates,
  uriTemplateOf,
} from "@avazal/server/public/mcp/mcp-resources";
import { OpenApi } from "@effect/platform";

export const API_ORIGIN = "https://api.avazal.com";
export const REGENERATE = "bun run docs:generate";

const DOCS_ROOT = join(import.meta.dirname, "..");

const RISK_LABELS = {
  read: "Read",
  inApp: "In app",
  outward: "Outward",
} as const;

interface Spec {
  readonly paths: Record<
    string,
    { readonly post?: { readonly tags?: readonly string[] } }
  >;
}

const specOf = () => ({
  ...OpenApi.fromApi(PublicApi),
  servers: [{ url: API_ORIGIN, description: "Avazal" }],
});

const tagOf = (spec: Spec, operation: PublicOperation) =>
  spec.paths[operation.path]?.post?.tags?.[0] ?? "other";

const titled = (tag: string) => tag.charAt(0).toUpperCase() + tag.slice(1);

const code = (text: string) => `\`${text}\``;

const scopeOf = ({ scope }: PublicOperation) =>
  scope === null ? "Any key" : code(scope);

const notesOf = (operation: PublicOperation) =>
  [
    operation.paginated ? "Paged" : undefined,
    operation.askFirst ? "Runs only, after approval" : undefined,
    operation.resource === null ? undefined : "Also a resource",
  ]
    .filter(Boolean)
    .join(", ");

const row = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;

const table = (head: readonly string[], rows: readonly (readonly string[])[]) =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

const toolRow = (operation: PublicOperation) => [
  code(operation.name),
  operation.title,
  scopeOf(operation),
  RISK_LABELS[operation.risk],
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

const resourceTable = () =>
  table(
    ["URI template", "Reads with", "What it returns"],
    resourceTemplates(agentOperations()).map((template) => [
      code(uriTemplateOf(template)),
      code(template.path.replace("/v1/", "").replace(".", "_")),
      template.title,
    ])
  );

const promptTable = () =>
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
  );

const personOnly = () =>
  publicOperations()
    .filter((operation) => operation.personOnly)
    .map(
      (operation) =>
        `- ${code(`POST ${operation.path}`)}: ${operation.title}. ${operation.description.split("\n\n")[0] ?? ""}`
    );

const toolCatalogue = (spec: Spec) =>
  [
    "---",
    "title: Tool catalogue",
    "description: Every MCP tool, resource and prompt, with the scope it needs and its risk.",
    "---",
    "",
    `{/* Generated from the public API by \`${REGENERATE}\`. Do not edit by hand. */}`,
    "",
    "Each tool is one API operation: `threads_list` is `POST /v1/threads.list`, with the same input and output. A key only sees the tools its scopes allow, so `tools/list` on a read-only key never shows a tool that writes.",
    "",
    "Risk says what a call can change. **Read** changes nothing. **In app** changes only Avazal, such as saving a draft. **Outward** reaches people or systems outside Avazal, such as sending an email or posting to Slack, and MCP clients see it as destructive. See [Authentication and scopes](/authentication#risk) for how each level behaves.",
    "",
    "## Tools",
    "",
    toolSections(spec).join("\n\n"),
    "",
    "## Resources",
    "",
    "Records with a stable address can also be read as MCP resources. The template's parameters are the tool's required inputs, in order. `resources/list` returns your documents, a page at a time.",
    "",
    resourceTable(),
    "",
    "## Prompts",
    "",
    "Prompts are ready-made tasks an MCP client can offer in its prompt menu. Each only appears when the key has its scope.",
    "",
    promptTable(),
    "",
    "## API only",
    "",
    "These operations are for people, not agents. They are in the [API reference](/api-reference/overview) but are never MCP tools, and an agent key can't call them.",
    "",
    ...personOnly(),
    "",
  ].join("\n");

export const docsFiles = () => {
  const spec = specOf();
  return [
    {
      path: join(DOCS_ROOT, "api-reference", "openapi.json"),
      content: `${JSON.stringify(spec)}\n`,
    },
    {
      path: join(DOCS_ROOT, "mcp-tools.mdx"),
      content: toolCatalogue(spec as unknown as Spec),
    },
  ];
};
