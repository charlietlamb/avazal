import {
  AGENT_SCOPES,
  type AgentScope,
  READ_SCOPES,
} from "@avazal/schema/agents/agent-scopes";

interface ScopeLevel {
  readonly label: string;
  readonly scopes: readonly AgentScope[];
}

interface ScopeArea {
  readonly area: string;
  readonly label: string;
  readonly levels: readonly ScopeLevel[];
}

const NONE: ScopeLevel = { label: "None", scopes: [] };

const readWrite = (
  read: AgentScope,
  write: AgentScope
): readonly ScopeLevel[] => [
  NONE,
  { label: "Read", scopes: [read] },
  { label: "Write", scopes: [read, write] },
];

export const SCOPE_AREAS: readonly ScopeArea[] = [
  {
    area: "mail",
    label: "Mail",
    levels: [
      NONE,
      { label: "Read", scopes: ["mail:read"] },
      { label: "Draft", scopes: ["mail:read", "mail:write"] },
      { label: "Send", scopes: ["mail:read", "mail:write", "mail:send"] },
    ],
  },
  {
    area: "chat",
    label: "Chat",
    levels: readWrite("chat:read", "chat:write"),
  },
  {
    area: "calendar",
    label: "Calendar",
    levels: readWrite("calendar:read", "calendar:write"),
  },
  {
    area: "documents",
    label: "Documents",
    levels: readWrite("documents:read", "documents:write"),
  },
  {
    area: "contacts",
    label: "Contacts",
    levels: readWrite("contacts:read", "contacts:write"),
  },
  {
    area: "linear",
    label: "Linear",
    levels: readWrite("linear:read", "linear:write"),
  },
  {
    area: "search",
    label: "Search",
    levels: [NONE, { label: "Read", scopes: ["search:read"] }],
  },
];

const inArea = (area: ScopeArea, scope: AgentScope) =>
  scope.startsWith(`${area.area}:`);

export const levelOf = (area: ScopeArea, scopes: readonly AgentScope[]) =>
  area.levels.findLast((level) =>
    level.scopes.every((scope) => scopes.includes(scope))
  ) ?? NONE;

export const withLevel = (
  scopes: readonly AgentScope[],
  area: ScopeArea,
  level: ScopeLevel
) =>
  AGENT_SCOPES.filter((scope) =>
    inArea(area, scope) ? level.scopes.includes(scope) : scopes.includes(scope)
  );

export const DEFAULT_SCOPES: readonly AgentScope[] = READ_SCOPES;

export const scopeSummary = (scopes: readonly AgentScope[]) => {
  if (scopes.length === AGENT_SCOPES.length) {
    return "Full access";
  }
  const granted = SCOPE_AREAS.map(
    (area) => [area.label, levelOf(area, scopes).label] as const
  ).filter(([, level]) => level !== NONE.label);
  if (granted.length === 0) {
    return "No access";
  }
  if (granted.every(([, level]) => level === "Read")) {
    return `Read only: ${granted.map(([area]) => area).join(", ")}`;
  }
  return granted
    .map(([area, level]) => `${area} ${level.toLowerCase()}`)
    .join(" · ");
};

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
