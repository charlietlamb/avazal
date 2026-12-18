import {
  MCP_GUIDE_URL,
  OPENAPI_URL,
  WORKSPACE_API_DOCS_URL,
} from "./public-site";

export const DEVELOPER_TITLE = "Avazal API, MCP and CLI";
export const DEVELOPER_DESCRIPTION =
  "Build a workspace integration with the Avazal API, connect an agent through MCP, or call operations from the macOS command line.";

export const developerResources = [
  {
    title: "Workspace API reference",
    href: WORKSPACE_API_DOCS_URL,
    description:
      "Call workspace operations over HTTP with a scoped API key. Browse the reference for inputs, outputs and permissions.",
  },
  {
    title: "Connect an MCP client",
    href: MCP_GUIDE_URL,
    description:
      "Connect to hosted or self-hosted Workspace, or to Ledger, using OAuth or scoped API keys.",
  },
  {
    title: "Avazal CLI",
    href: `${MCP_GUIDE_URL}#local-macos-clients`,
    description:
      "Use the command-line tool that ships with Avazal for Mac to discover operations and call them from your terminal.",
  },
];

export const openApiResource = {
  title: "OpenAPI specification",
  href: OPENAPI_URL,
};
