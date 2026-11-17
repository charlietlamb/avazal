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
  readonly description: string;
  readonly label: string;
  readonly levels: readonly ScopeLevel[];
}

const NONE: ScopeLevel = { label: "None", scopes: [] };

export const SCOPE_AREAS: readonly ScopeArea[] = [
  {
    area: "mail",
    label: "Mail",
    description: "Threads, drafts and labels",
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
    description: "Conversations and messages",
    levels: [
      NONE,
      { label: "Read", scopes: ["chat:read"] },
      { label: "Post", scopes: ["chat:read", "chat:write"] },
    ],
  },
  {
    area: "calendar",
    label: "Calendar",
    description: "Calendars and events",
    levels: [
      NONE,
      { label: "Read", scopes: ["calendar:read"] },
      { label: "Respond", scopes: ["calendar:read", "calendar:write"] },
    ],
  },
  {
    area: "documents",
    label: "Documents",
    description: "Docs and canvases",
    levels: [
      NONE,
      { label: "Read", scopes: ["documents:read"] },
      { label: "Edit", scopes: ["documents:read", "documents:write"] },
    ],
  },
  {
    area: "contacts",
    label: "Contacts",
    description: "People and companies",
    levels: [
      NONE,
      { label: "Read", scopes: ["contacts:read"] },
      { label: "Edit", scopes: ["contacts:read", "contacts:write"] },
    ],
  },
  {
    area: "search",
    label: "Search",
    description: "Search across everything",
    levels: [NONE, { label: "Read", scopes: ["search:read"] }],
  },
  {
    area: "runs",
    label: "Agent runs",
    description: "Find, start and steer runs",
    levels: [
      NONE,
      { label: "Read", scopes: ["runs:read"] },
      { label: "Control", scopes: ["runs:read", "runs:write"] },
    ],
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
