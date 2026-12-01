import { join } from "node:path";
import { promptsSnippet, resourcesSnippet, toolCatalogue } from "./catalogue";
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
import { type Spec, specOf } from "./spec";

export const DOCS_ROOT = join(import.meta.dirname, "..");

const snippetAt = (name: string, content: string) => ({
  path: join(DOCS_ROOT, "snippets", `${name}.mdx`),
  content,
});

export const docsFiles = () => {
  const spec = specOf();
  const shape = spec as unknown as Spec;
  return [
    {
      path: join(DOCS_ROOT, "api-reference", "openapi.json"),
      content: `${JSON.stringify(spec)}\n`,
    },
    { path: join(DOCS_ROOT, "mcp-tools.mdx"), content: toolCatalogue(shape) },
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
  ];
};
