import {
  API_PATH,
  API_REFERENCE_PATH,
  MCP_PATH,
  OPENAPI_PATH,
} from "@avazal/schema/public/endpoints";
import { API_ORIGIN, DOCS_ORIGIN, SITE_ORIGIN } from "../lib/site/public-site";
import { agentSkillsDocuments } from "./agent-skills";
import { schemaFeedDocuments } from "./schema-feed";

const ARD_PATH = "/.well-known/ard.json";
const AI_CATALOG_PATH = "/.well-known/ai-catalog.json";
const API_CATALOG_PATH = "/.well-known/api-catalog";
const SERVER_CARD_PATH = "/.well-known/mcp/server-card.json";
const MCP_PROXY_CARD_PATH = `${MCP_PATH}/server-card`;
const SERVER_CARD_TYPE = "application/mcp-server-card+json";
const OPENAPI_TYPE = "application/vnd.oai.openapi+json;version=3.1";
const openapiUrl = new URL(OPENAPI_PATH, API_ORIGIN).href;

const trustManifest = {
  identity: "https://avazal.com/",
  identityType: "https",
};

const catalog = {
  specVersion: "1.0",
  entries: [
    {
      identifier: "urn:air:avazal.com:workspace:mcp",
      trustManifest,
      displayName: "Avazal Workspace MCP",
      type: SERVER_CARD_TYPE,
      url: new URL(SERVER_CARD_PATH, SITE_ORIGIN).href,
      description:
        "Search and work with connected mail, Slack, tasks, documents, and calendar. Requires Avazal sign-in or an API key.",
      capabilities: ["search_query", "conversations_list", "documents_list"],
      representativeQueries: [
        "Find a message across my connected email and Slack",
        "List documents in my Avazal workspace",
      ],
    },
    {
      identifier: "urn:air:avazal.com:docs:mcp",
      trustManifest,
      displayName: "Avazal Docs MCP",
      type: SERVER_CARD_TYPE,
      url: new URL(SERVER_CARD_PATH, DOCS_ORIGIN).href,
      description:
        "Search and retrieve Avazal's public developer documentation without credentials.",
      capabilities: ["search_avazal", "query_docs_filesystem_avazal"],
      representativeQueries: [
        "How do I connect an MCP client to Avazal?",
        "What does the Avazal messages API accept?",
      ],
    },
    {
      identifier: "urn:air:avazal.com:workspace:openapi",
      trustManifest,
      displayName: "Avazal Public API",
      type: OPENAPI_TYPE,
      url: openapiUrl,
      description:
        "OpenAPI description for Avazal's workspace API. The specification is public; workspace operations require credentials.",
      representativeQueries: [
        "How do I search my Avazal workspace over HTTP?",
        "Which API operation lists conversations?",
      ],
    },
  ],
};

const openapiLink = { href: openapiUrl, type: OPENAPI_TYPE };

const apiCatalog = {
  linkset: [
    {
      anchor: new URL(API_CATALOG_PATH, SITE_ORIGIN).href,
      item: [{ ...openapiLink, title: "Avazal Public API" }],
    },
    {
      anchor: new URL(API_PATH, API_ORIGIN).href,
      "service-desc": [openapiLink],
      "service-doc": [
        {
          href: new URL(API_REFERENCE_PATH, API_ORIGIN).href,
          type: "text/html",
        },
      ],
    },
  ],
};

const serverCard = {
  $schema:
    "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: "com.avazal/mcp",
  title: "Avazal Workspace MCP",
  version: "1.0.0",
  description:
    "Search and work with your mail, Slack, tasks, documents, contacts, and calendar.",
  websiteUrl: new URL("/connect", DOCS_ORIGIN).href,
  icons: [
    {
      src: new URL("/favicon.svg", SITE_ORIGIN).href,
      mimeType: "image/svg+xml",
    },
  ],
  remotes: [
    { type: "streamable-http", url: new URL(MCP_PATH, API_ORIGIN).href },
  ],
};

const proxyServerCard = {
  ...serverCard,
  remotes: [
    { type: "streamable-http", url: new URL(MCP_PATH, SITE_ORIGIN).href },
  ],
};

const catalogBody = JSON.stringify(catalog);
const documents = new Map([
  ...agentSkillsDocuments,
  ...schemaFeedDocuments,
  [ARD_PATH, { body: catalogBody, type: "application/json" }],
  [AI_CATALOG_PATH, { body: catalogBody, type: "application/ai-catalog+json" }],
  [
    API_CATALOG_PATH,
    {
      body: JSON.stringify(apiCatalog),
      type: 'application/linkset+json;profile="https://www.rfc-editor.org/info/rfc9727"',
    },
  ],
  [
    SERVER_CARD_PATH,
    { body: JSON.stringify(serverCard), type: SERVER_CARD_TYPE },
  ],
  [
    MCP_PROXY_CARD_PATH,
    { body: JSON.stringify(proxyServerCard), type: SERVER_CARD_TYPE },
  ],
]);

export const discoveryCatalogResponse = (request: Request) => {
  const document = documents.get(new URL(request.url).pathname);
  if (!document) {
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  return new Response(request.method === "HEAD" ? null : document.body, {
    headers: { "Content-Type": document.type },
  });
};
