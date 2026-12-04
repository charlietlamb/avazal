import { KEY_EXPIRY_OPTIONS } from "@avazal/schema/agents/agent-keys";
import {
  AGENT_SCOPES,
  SCOPE_DESCRIPTIONS,
} from "@avazal/schema/agents/agent-scopes";
import {
  DEFAULT_SCOPES,
  levelGranting,
} from "@avazal/schema/agents/scope-levels";
import {
  APP_CLI_PATH,
  APP_CLOSED_MESSAGE,
  localMcpUrl,
} from "@avazal/schema/desktop/local-mcp";
import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import {
  API_KEY_HEADER,
  RUN_HEADER,
} from "@avazal/schema/public/agent-authentication";
import { agentOperations } from "@avazal/schema/public/catalog";
import { DOCS_URL } from "@avazal/schema/public/docs";
import {
  API_KEY_ENV,
  API_KEY_EXAMPLE,
  API_KEY_PREFIX,
  API_ORIGIN,
  API_REFERENCE_PATH,
  API_URL_ENV,
  OPENAPI_PATH,
  operationOf,
  operationPath,
  WORK_API_ORIGIN,
} from "@avazal/schema/public/endpoints";
import { bearer, remoteMcpUrl } from "@avazal/schema/public/mcp-config";
import { RISK_LEVELS, type Risk, toolHints } from "@avazal/schema/public/risk";
import { code, fence, listOf, snippet, table } from "./markdown";
import type { Spec } from "./spec";

const EXAMPLES_PER_RISK = 3;
const ID_PATTERN = /^\^([a-z]+_)\[\\s\\S\]\*\?\$$/;

export const FACTS = {
  apiOrigin: API_ORIGIN,
  cliOrigin: WORK_API_ORIGIN,
  operationUrl: `${API_ORIGIN}${operationPath("<resource>.<action>")}`,
  openapiUrl: `${API_ORIGIN}${OPENAPI_PATH}`,
  referenceUrl: `${API_ORIGIN}${API_REFERENCE_PATH}`,
  mcpUrl: remoteMcpUrl(),
  localMcpUrl: localMcpUrl(),
  docsUrl: DOCS_URL,
  keyHeader: API_KEY_HEADER,
  runHeader: RUN_HEADER,
  traceHeader: TRACE_ID_HEADER,
  keyPrefix: API_KEY_PREFIX,
  keyExample: API_KEY_EXAMPLE,
  keyExpiry: listOf(KEY_EXPIRY_OPTIONS.map(({ label }) => label)),
  keyEnv: API_KEY_ENV,
  urlEnv: API_URL_ENV,
  cliPath: APP_CLI_PATH,
  appClosed: APP_CLOSED_MESSAGE,
} as const;

export const factsSnippet = () =>
  snippet(
    Object.entries(FACTS)
      .map(
        ([name, value]) => `export const ${name} = ${JSON.stringify(value)};`
      )
      .join("\n")
  );

export const keyHeadersSnippet = () =>
  snippet(
    fence("http", `Authorization: ${bearer(API_KEY_EXAMPLE)}`),
    fence("http", `${API_KEY_HEADER}: ${API_KEY_EXAMPLE}`)
  );

export const scopesSnippet = () =>
  snippet(
    table(
      ["Scope", "Allows", "Settings level", "On for new keys"],
      AGENT_SCOPES.map((scope) => [
        code(scope),
        SCOPE_DESCRIPTIONS[scope],
        levelGranting(scope) ?? "",
        DEFAULT_SCOPES.includes(scope) ? "Yes" : "No",
      ])
    )
  );

const sentence = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const hintsOf = (risk: Risk) =>
  Object.entries(toolHints(risk, false))
    .filter(([, on]) => on)
    .map(([hint]) => code(hint))
    .join(", ") || "None";

const examplesOf = (risk: Risk) =>
  agentOperations()
    .filter((operation) => operation.risk === risk && !operation.askFirst)
    .slice(0, EXAMPLES_PER_RISK)
    .map((operation) => code(operationOf(operation.path)))
    .join(", ");

export const risksSnippet = () =>
  snippet(
    table(
      ["Risk", "Means", "MCP hints", "Examples"],
      Object.entries(RISK_LEVELS).map(([risk, { means }]) => [
        code(risk),
        sentence(means),
        hintsOf(risk as Risk),
        examplesOf(risk as Risk),
      ])
    )
  );

export const approvalOnlySnippet = () =>
  snippet(
    agentOperations()
      .filter((operation) => operation.askFirst)
      .map(
        (operation) =>
          `- ${code(operationOf(operation.path))}: ${operation.title}`
      )
      .join("\n")
  );

const idRows = (spec: Spec) =>
  Object.entries(spec.components.schemas).flatMap(([name, schema]) => {
    const prefix = ID_PATTERN.exec(schema.pattern ?? "")?.[1];
    if (prefix === undefined) {
      return [];
    }
    if (
      schema.description === undefined ||
      schema.description.startsWith("a ")
    ) {
      throw new Error(`${name} needs a description for the ids page.`);
    }
    return [[prefix, schema.description]];
  });

export const idsSnippet = (spec: Spec) =>
  snippet(
    table(
      ["Prefix", "Points to"],
      idRows(spec)
        .toSorted(([a = ""], [b = ""]) => a.localeCompare(b))
        .map(([prefix = "", description = ""]) => [code(prefix), description])
    )
  );
