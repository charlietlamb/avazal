import { DOCS_URL } from "@avazal/schema/public/docs";
import {
  API_ORIGIN,
  API_PATH,
  API_REFERENCE_PATH,
  MCP_PATH,
  OPENAPI_PATH,
  SITE_ORIGIN,
} from "@avazal/schema/public/endpoints";
import {
  MCP_GUIDE_URL,
  WORKSPACE_MCP_SERVER_CARD_PATH,
} from "../lib/site/public-site";
import { agentSkillsDocuments } from "./agent-skills";
import { schemaFeedDocuments } from "./schema-feed";

const ARD_PATH = "/.well-known/ard.json";
const AI_CATALOG_PATH = "/.well-known/ai-catalog.json";
const API_CATALOG_PATH = "/.well-known/api-catalog";
const SERVER_CARD_PATH = "/.well-known/mcp/server-card.json";
const DOCS_CARD_PATH = "/.well-known/mcp/docs-server-card.json";
const SERVER_CARD_TYPE = "application/mcp-server-card+json";
const OPENAPI_TYPE = "application/vnd.oai.openapi+json;version=3.1";

const trustManifest = {
  identity: "https://avazal.com/",
  identityType: "https",
};

const catalog = (site: string, api: string) => ({
  specVersion: "1.0",
  entries: [
    {
      identifier: "urn:air:avazal.com:workspace:mcp",
      trustManifest,
      displayName: "Avazal Workspace MCP",
      type: SERVER_CARD_TYPE,
      url: new URL(SERVER_CARD_PATH, site).href,
      description:
        "Search and work with connected mail, Slack, tasks, documents, and calendar. Requires Avazal sign-in or an API key.",
      capabilities: ["whoami", "search", "read"],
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
      url: new URL(DOCS_CARD_PATH, site).href,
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
      url: new URL(OPENAPI_PATH, api).href,
      description:
        "OpenAPI description for Avazal's workspace API. The specification is public; workspace operations require credentials.",
      representativeQueries: [
        "How do I search my Avazal workspace over HTTP?",
        "Which API operation lists conversations?",
      ],
    },
  ],
});

const apiCatalog = (site: string, api: string) => {
  const openapiLink = {
    href: new URL(OPENAPI_PATH, api).href,
    type: OPENAPI_TYPE,
  };
  return {
    linkset: [
      {
        anchor: new URL(API_CATALOG_PATH, site).href,
        item: [{ ...openapiLink, title: "Avazal Public API" }],
      },
      {
        anchor: new URL(API_PATH, api).href,
        "service-desc": [openapiLink],
        "service-doc": [
          {
            href: new URL(API_REFERENCE_PATH, api).href,
            type: "text/html",
          },
        ],
      },
    ],
  };
};

const serverCard = (site: string, api: string) => ({
  $schema:
    "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: "com.avazal/mcp",
  title: "Avazal Workspace MCP",
  version: "1.0.0",
  description:
    "Search and work with your mail, Slack, tasks, documents, contacts, and calendar.",
  websiteUrl: MCP_GUIDE_URL,
  icons: [
    {
      src: new URL("/favicon.svg", site).href,
      mimeType: "image/svg+xml",
    },
  ],
  remotes: [{ type: "streamable-http", url: new URL(MCP_PATH, api).href }],
});

const docsServerCard = {
  $schema:
    "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: "com.avazal/docs-mcp",
  title: "Avazal Docs MCP",
  version: "1.0.0",
  description:
    "Search Avazal's public developer documentation without credentials.",
  websiteUrl: DOCS_URL,
  remotes: [{ type: "streamable-http", url: new URL("/mcp", DOCS_URL).href }],
};

const catalogDocuments = (site: string, api: string) => {
  const catalogBody = JSON.stringify(catalog(site, api));
  const workspaceCard = {
    body: JSON.stringify(serverCard(site, api)),
    type: SERVER_CARD_TYPE,
  };
  return new Map([
    [ARD_PATH, { body: catalogBody, type: "application/json" }],
    [
      AI_CATALOG_PATH,
      { body: catalogBody, type: "application/ai-catalog+json" },
    ],
    [
      API_CATALOG_PATH,
      {
        body: JSON.stringify(apiCatalog(site, api)),
        type: 'application/linkset+json;profile="https://www.rfc-editor.org/info/rfc9727"',
      },
    ],
    [SERVER_CARD_PATH, workspaceCard],
    [WORKSPACE_MCP_SERVER_CARD_PATH, workspaceCard],
    [
      DOCS_CARD_PATH,
      { body: JSON.stringify(docsServerCard), type: SERVER_CARD_TYPE },
    ],
  ]);
};

const publicDocuments = new Map<string, { body: string; type: string }>([
  ...agentSkillsDocuments,
  ...schemaFeedDocuments,
]);
const hostedCatalogDocuments = catalogDocuments(SITE_ORIGIN, API_ORIGIN);
export const discoveryCatalogResponse = (
  request: Request,
  apiOrigin = process.env.API_ORIGIN ?? API_ORIGIN
) => {
  const { pathname, origin } = new URL(request.url);
  const hosted = hostedCatalogDocuments.get(pathname);
  const document =
    hosted && (origin !== SITE_ORIGIN || apiOrigin !== API_ORIGIN)
      ? catalogDocuments(origin, apiOrigin).get(pathname)
      : (hosted ?? publicDocuments.get(pathname));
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
