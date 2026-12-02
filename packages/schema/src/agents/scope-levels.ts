import { AGENT_SCOPES, type AgentScope, READ_SCOPES } from "./agent-scopes";

interface ScopeLevel {
  readonly label: string;
  readonly scopes: readonly AgentScope[];
}

export interface ScopeArea {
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

const readWriteArea = (
  area: string,
  label: string,
  read: AgentScope,
  write: AgentScope
): ScopeArea => ({ area, label, levels: readWrite(read, write) });

export const SCOPE_AREAS: readonly ScopeArea[] = [
  {
    area: "messages",
    label: "Messages",
    levels: [
      NONE,
      { label: "Read", scopes: ["messages:read"] },
      { label: "Draft", scopes: ["messages:read", "messages:write"] },
      {
        label: "Send",
        scopes: ["messages:read", "messages:write", "messages:send"],
      },
    ],
  },
  readWriteArea("tasks", "Tasks", "tasks:read", "tasks:write"),
  readWriteArea("documents", "Documents", "documents:read", "documents:write"),
  readWriteArea("events", "Events", "events:read", "events:write"),
  readWriteArea("people", "People", "people:read", "people:write"),
  readWriteArea(
    "automations",
    "Automations",
    "automations:read",
    "automations:write"
  ),
  readWriteArea("settings", "Settings", "settings:read", "settings:write"),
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

export const areasWithin = (allowed: readonly string[]) =>
  SCOPE_AREAS.map(
    (area): ScopeArea => ({
      ...area,
      levels: area.levels.filter((level) =>
        level.scopes.every((scope) => allowed.includes(scope))
      ),
    })
  ).filter((area) => area.levels.length > 1);

export const lowestLevels = (areas: readonly ScopeArea[]) =>
  areas.flatMap((area) => area.levels[1]?.scopes ?? []);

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

export const levelGranting = (scope: AgentScope) =>
  SCOPE_AREAS.flatMap((area) => {
    const level = area.levels.find((entry) => entry.scopes.includes(scope));
    return level === undefined ? [] : [`${area.label}: ${level.label}`];
  })[0];
