import {
  AGENT_SCOPES,
  type AgentScope,
  READ_SCOPES,
} from "@avazal/schema/agents/agent-scopes";

const SCOPE_LABELS: Record<AgentScope, string> = {
  "mail:read": "Read mail",
  "mail:write": "Draft and organise mail",
  "mail:send": "Send mail",
  "chat:read": "Read chat",
  "chat:write": "Post in chat",
  "calendar:read": "Read calendar",
  "calendar:write": "Respond to events",
  "documents:read": "Read documents",
  "documents:write": "Edit documents",
  "contacts:read": "Read contacts",
  "contacts:write": "Edit contacts",
  "search:read": "Search everything",
};

export const SCOPE_OPTIONS = AGENT_SCOPES.map((scope) => ({
  scope,
  label: SCOPE_LABELS[scope],
}));

export const DEFAULT_SCOPES: readonly AgentScope[] = READ_SCOPES;

const scopesByArea = (scopes: readonly AgentScope[]) => {
  const areas = new Map<string, string[]>();
  for (const scope of scopes) {
    const [area = scope, level = ""] = scope.split(":");
    areas.set(area, [...(areas.get(area) ?? []), level]);
  }
  return areas;
};

export const scopeSummary = (scopes: readonly AgentScope[]) => {
  if (scopes.length === AGENT_SCOPES.length) {
    return "Full access";
  }
  const areas = scopesByArea(scopes);
  if (scopes.every((scope) => scope.endsWith(":read"))) {
    return `Read only: ${[...areas.keys()].join(", ")}`;
  }
  return [...areas]
    .map(([area, levels]) => `${area} ${levels.join("/")}`)
    .join(", ");
};

export const toggleScope = (
  scopes: readonly AgentScope[],
  scope: AgentScope
) =>
  scopes.includes(scope)
    ? scopes.filter((found) => found !== scope)
    : AGENT_SCOPES.filter((found) => found === scope || scopes.includes(found));

export const mcpConfig = (origin: string, secret: string) =>
  JSON.stringify(
    {
      mcpServers: {
        avazal: {
          type: "http",
          url: `${origin}/mcp`,
          headers: { Authorization: `Bearer ${secret}` },
        },
      },
    },
    null,
    2
  );
