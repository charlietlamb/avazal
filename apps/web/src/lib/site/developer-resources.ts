import { DOCS_URL } from "@avazal/schema/public/docs";
import { MCP_GUIDE_URL, OPENAPI_URL } from "./public-site";

export const DEVELOPER_TITLE = "Avazal API, MCP and CLI";
export const DEVELOPER_DESCRIPTION =
  "Build a workspace integration with the Avazal API, connect an agent through MCP, or call operations from the macOS command line.";

export const developerResources = [
  {
    title: "Avazal API reference",
    href: `${DOCS_URL}/api-reference/overview`,
    description:
      "Call workspace operations over HTTP with a scoped API key. Browse the reference for inputs, outputs and permissions.",
  },
  {
    title: "Avazal MCP server",
    href: MCP_GUIDE_URL,
    description:
      "Connect an MCP client to Avazal and authorize it to work with workspace data. The connection guide covers OAuth, API keys and local connections.",
  },
  {
    title: "Avazal CLI",
    href: `${DOCS_URL}/cli`,
    description:
      "Use the command-line tool that ships with Avazal for Mac to discover operations and call them from your terminal.",
  },
];

export const openApiResource = {
  title: "OpenAPI specification",
  href: OPENAPI_URL,
};
