import { Array as Arr, Option, Schema } from "effect";

export const CONCEPTS = [
  "messages",
  "tasks",
  "documents",
  "events",
  "people",
  "automations",
] as const;

export const Concept = Schema.Literal(...CONCEPTS);
export type Concept = typeof Concept.Type;

export const AGENT_SCOPES = [
  "messages:read",
  "messages:write",
  "messages:send",
  "tasks:read",
  "tasks:write",
  "documents:read",
  "documents:write",
  "events:read",
  "events:write",
  "people:read",
  "people:write",
  "automations:read",
  "automations:write",
  "settings:read",
  "settings:write",
  "search:read",
] as const;

export const AgentScope = Schema.Literal(...AGENT_SCOPES).annotations({
  identifier: "AgentScope",
  description: "A concept and the action an agent may take on it.",
});
export type AgentScope = typeof AgentScope.Type;

export const SCOPE_DESCRIPTIONS: Readonly<Record<AgentScope, string>> = {
  "messages:read":
    "Read conversations, messages, drafts, scheduled sends, files, emoji and the agent inbox, across chat and email",
  "messages:write":
    "Save drafts, change read, pinned, saved and done state, react, manage conversations and bookmarks, upload and delete files",
  "messages:send": "Send messages, replies, drafts and scheduled sends",
  "tasks:read":
    "Read lists, tasks and their comments, from Slack Lists and Linear",
  "tasks:write":
    "Create, update and delete lists and tasks, comment on them, and link them to documents and pull requests",
  "documents:read": "Read documents, canvases, revisions and their comments",
  "documents:write":
    "Create, edit, move, delete, restore and publish documents, and comment on canvases",
  "events:read": "Read calendar events and huddles, and find free times",
  "events:write": "Answer invites and book meetings",
  "people:read": "Read contacts, workspace members and user groups",
  "people:write":
    "Pin, hide or rename contacts, and change your own profile and status",
  "automations:read": "Read triggers and the asks you owe",
  "automations:write":
    "Create and change triggers, mark and claim asks, start agent runs and send reminders and notices",
  "settings:read":
    "Read your drafting, availability, calendar and assistant settings",
  "settings:write":
    "Change your drafting, availability, calendar and assistant settings",
  "search:read": "Search everything and turn links into ids",
};

export const AgentScopes = Schema.Array(AgentScope).pipe(Schema.minItems(1));
export type AgentScopes = typeof AgentScopes.Type;

export const READ_SCOPES = AGENT_SCOPES.filter((scope) =>
  scope.endsWith(":read")
);

export type Access = "read" | "write";

/* A shared sub-resource such as comments needs the scope of the object it is on. */
export interface TargetScope {
  readonly access: Access;
  readonly concepts: readonly Concept[];
}

export type ScopeRule = AgentScope | TargetScope | null;

export const isTargetScope = (rule: ScopeRule): rule is TargetScope =>
  typeof rule === "object" && rule !== null;

export const conceptScope = (concept: Concept, access: Access) =>
  `${concept}:${access}` as AgentScope;

export const scopeLabel = (rule: ScopeRule) => {
  if (rule === null) {
    return "any key";
  }
  return isTargetScope(rule)
    ? rule.concepts
        .map((concept) => conceptScope(concept, rule.access))
        .join(" or ")
    : rule;
};

type Permissions = Readonly<Record<string, readonly string[]>>;

const isAgentScope = Schema.is(AgentScope);

export const scopesToPermissions = (scopes: readonly AgentScope[]) =>
  Arr.reduce(
    Arr.dedupe(scopes),
    {} as Record<string, string[]>,
    (acc, scope) => {
      const [resource, action] = scope.split(":") as [string, string];
      return { ...acc, [resource]: [...(acc[resource] ?? []), action] };
    }
  );

export const scopesFromPermissions = (
  permissions: Permissions | null | undefined
): readonly AgentScope[] =>
  Object.entries(permissions ?? {})
    .flatMap(([resource, actions]) =>
      actions.map((action) => `${resource}:${action}`)
    )
    .filter(isAgentScope);

export const grants = (scopes: readonly AgentScope[], wanted: AgentScope) =>
  scopes.includes(wanted);

export const allows = (scopes: readonly AgentScope[], rule: ScopeRule) => {
  if (rule === null) {
    return true;
  }
  return isTargetScope(rule)
    ? rule.concepts.some((concept) =>
        grants(scopes, conceptScope(concept, rule.access))
      )
    : grants(scopes, rule);
};

export const narrowScopes = (
  scopes: readonly AgentScope[],
  allowed: readonly AgentScope[]
): Option.Option<AgentScopes> => {
  const kept = scopes.filter((scope) => allowed.includes(scope));
  return Arr.isNonEmptyReadonlyArray(kept) ? Option.some(kept) : Option.none();
};
