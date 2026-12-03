import {
  DOCS_ORIGIN,
  MCP_GUIDE_URL,
  OPENAPI_URL,
  PRODUCT_DESCRIPTION,
  PRODUCT_TITLE,
  SITE_ORIGIN,
} from "@/lib/site/public-site";

const docsPage = (path: string) => new URL(path, DOCS_ORIGIN).href;

const integrationDocs = {
  api: [
    {
      title: "API reference",
      url: docsPage("/api-reference/overview"),
    },
    { title: "Quickstart", url: docsPage("/quickstart") },
    { title: "OpenAPI specification", url: OPENAPI_URL },
  ],
  authentication: [
    {
      title: "Authentication and scopes",
      url: docsPage("/authentication"),
    },
  ],
  cli: [{ title: "CLI quickstart", url: docsPage("/cli") }],
  mcp: [
    { title: "Connect an agent", url: MCP_GUIDE_URL },
    { title: "MCP tool catalogue", url: docsPage("/mcp-tools") },
  ],
} as const;

export const webMcpData = JSON.stringify({
  product: {
    name: "Avazal",
    title: PRODUCT_TITLE,
    description: PRODUCT_DESCRIPTION,
    website: SITE_ORIGIN,
    overview: docsPage("/introduction"),
    macDownload: new URL("/download", SITE_ORIGIN).href,
  },
  integrationDocs,
});
