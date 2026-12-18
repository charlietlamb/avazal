import { DOCS_URL } from "@avazal/schema/public/docs";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/site/home-copy";
import {
  MCP_GUIDE_URL,
  OPENAPI_URL,
  WORKSPACE_API_DOCS_URL,
} from "@/lib/site/public-site";

const docsPage = (path: string) => new URL(path, DOCS_URL).href;

const integrationDocs = {
  api: [
    {
      title: "Workspace API reference",
      url: WORKSPACE_API_DOCS_URL,
    },
    { title: "Ledger quickstart", url: docsPage("/quickstart") },
    { title: "OpenAPI specification", url: OPENAPI_URL },
  ],
  authentication: [
    {
      title: "Authentication and scopes",
      url: new URL("/auth.md", SITE_ORIGIN).href,
    },
  ],
  cli: [
    {
      title: "macOS CLI and local MCP",
      url: `${MCP_GUIDE_URL}#local-macos-clients`,
    },
  ],
  mcp: [
    { title: "Connect an agent", url: MCP_GUIDE_URL },
    {
      title: "Workspace MCP toolsets",
      url: `${MCP_GUIDE_URL}#workspace-toolsets`,
    },
  ],
} as const;

export const webMcpData = JSON.stringify({
  product: {
    name: "Avazal",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    website: SITE_ORIGIN,
    overview: docsPage("/introduction"),
    macDownload: new URL("/download", SITE_ORIGIN).href,
  },
  integrationDocs,
});
