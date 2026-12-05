import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
  guideToolsSnippet,
  promptsSnippet,
  resourcesSnippet,
  toolCatalogue,
} from "./catalogue";
import {
  cliLinkSnippet,
  localClientsSnippet,
  remoteClientsSnippet,
  remoteConfigSnippet,
} from "./connect";
import {
  approvalOnlySnippet,
  factsSnippet,
  idsSnippet,
  keyHeadersSnippet,
  risksSnippet,
  scopesSnippet,
} from "./facts";
import { operationsMentioned } from "./mentions";
import { ledgerSpecOf, type Spec, specOf } from "./spec";

export const DOCS_ROOT = join(import.meta.dirname, "..");
const GUIDES = join(DOCS_ROOT, "guides");

const snippetAt = (name: string, content: string) => ({
  path: join(DOCS_ROOT, "snippets", `${name}.mdx`),
  content,
});

export const guideToolsName = (guide: string) =>
  `${basename(guide, ".mdx")}-tools`;

const guideSnippets = () =>
  readdirSync(GUIDES)
    .filter((name) => name.endsWith(".mdx"))
    .toSorted()
    .map((name) =>
      snippetAt(
        guideToolsName(name),
        guideToolsSnippet(
          operationsMentioned(readFileSync(join(GUIDES, name), "utf8"))
        )
      )
    );

export const docsFiles = () => {
  const spec = specOf();
  const shape = spec as unknown as Spec;
  return [
    {
      path: join(DOCS_ROOT, "api-reference", "openapi.json"),
      content: `${JSON.stringify(spec)}\n`,
    },
    {
      path: join(DOCS_ROOT, "ledger-reference", "openapi.json"),
      content: `${JSON.stringify(ledgerSpecOf())}\n`,
    },
    { path: join(DOCS_ROOT, "mcp-tools.mdx"), content: toolCatalogue() },
    snippetAt("facts", factsSnippet()),
    snippetAt("key-headers", keyHeadersSnippet()),
    snippetAt("scopes", scopesSnippet()),
    snippetAt("risks", risksSnippet()),
    snippetAt("approval-only", approvalOnlySnippet()),
    snippetAt("ids", idsSnippet(shape)),
    snippetAt("remote-mcp-config", remoteConfigSnippet()),
    snippetAt("remote-mcp-clients", remoteClientsSnippet()),
    snippetAt("local-mcp-clients", localClientsSnippet()),
    snippetAt("cli-link", cliLinkSnippet()),
    snippetAt("resources", resourcesSnippet()),
    snippetAt("prompts", promptsSnippet()),
    ...guideSnippets(),
  ];
};
