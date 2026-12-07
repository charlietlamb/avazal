import { API_ORIGIN, ICON_URL, MCP_PATH, SITE_ORIGIN } from "./endpoints";

export const MCP_SERVER_NAME = "avazal-workspace";
export const MCP_SERVER_ICONS = [
  { src: ICON_URL, mimeType: "image/png", sizes: ["512x512"] },
  {
    src: `${SITE_ORIGIN}/favicon.svg`,
    mimeType: "image/svg+xml",
    sizes: ["any"],
  },
];
export const CODEX_SECTION = `[mcp_servers.${MCP_SERVER_NAME}]`;

type TomlValue = string | readonly string[];

const tomlValue = (value: TomlValue) =>
  typeof value === "string"
    ? JSON.stringify(value)
    : `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;

export const codexConfig = (fields: Readonly<Record<string, TomlValue>>) =>
  [
    CODEX_SECTION,
    ...Object.entries(fields).map(
      ([field, value]) => `${field} = ${tomlValue(value)}`
    ),
  ].join("\n");

export const mcpServersConfig = (entry: object) =>
  JSON.stringify({ mcpServers: { [MCP_SERVER_NAME]: entry } }, null, 2);

export const bearer = (secret: string) => `Bearer ${secret}`;

export const remoteMcpUrl = (origin: string = API_ORIGIN) =>
  `${origin}${MCP_PATH}`;

export const remoteMcpConfig = (origin: string, secret: string) =>
  mcpServersConfig({
    type: "http",
    url: remoteMcpUrl(origin),
    headers: { Authorization: bearer(secret) },
  });
