import { Array as Arr, Option, Schema } from "effect";

export const AGENT_SCOPES = [
  "mail:read",
  "mail:write",
  "mail:send",
  "chat:read",
  "chat:write",
  "calendar:read",
  "calendar:write",
  "documents:read",
  "documents:write",
  "contacts:read",
  "contacts:write",
  "linear:read",
  "linear:write",
  "search:read",
] as const;

export const AgentScope = Schema.Literal(...AGENT_SCOPES).annotations({
  identifier: "AgentScope",
  description: "A resource and the action an agent may take on it.",
});
export type AgentScope = typeof AgentScope.Type;

export const SCOPE_DESCRIPTIONS: Readonly<Record<AgentScope, string>> = {
  "mail:read":
    "List and read email threads, new-message drafts, scheduled sends, connected mailboxes and send-as addresses, download attachments, read reply drafting settings",
  "mail:write":
    "Archive or mark threads, ask Avazal to draft a reply and edit, keep or discard it, create, save, forward and delete new-message drafts, upload attachments, undo a send, change reply drafting settings",
  "mail:send":
    "Send replies and new messages, reschedule a scheduled send or send it now",
  "chat:read":
    "Read workspaces, channels, DMs, messages, threads, Slack Lists and your todos, search chat, wait for @mentions",
  "chat:write":
    "Post, edit, react, save chat drafts, manage assistant tasks, reminders and triggers, and complete, archive and link work items",
  "calendar:read":
    "List calendars and events, read an event, read scheduling preferences, find free times, read a booked meeting",
  "calendar:write":
    "Accept, decline or tentatively accept invites, choose which calendars show, change scheduling preferences, book a meeting someone accepted",
  "documents:read":
    "List and read documents, their history and public links, and list and read Slack canvases",
  "documents:write":
    "Create, edit, move, delete and restore documents, draft and publish canvas edits, and turn public links on or off",
  "contacts:read": "List, search and read contacts",
  "contacts:write": "Pin, hide or rename contacts",
  "linear:read":
    "Read the Linear connection, teams, views, issues and comments",
  "linear:write": "Create and update Linear issues and comment on them",
  "search:read": "Search everything and open pasted links",
};

export const AgentScopes = Schema.Array(AgentScope).pipe(Schema.minItems(1));
export type AgentScopes = typeof AgentScopes.Type;

export const READ_SCOPES = AGENT_SCOPES.filter((scope) =>
  scope.endsWith(":read")
);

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

export const narrowScopes = (
  scopes: readonly AgentScope[],
  allowed: readonly AgentScope[]
): Option.Option<AgentScopes> => {
  const kept = scopes.filter((scope) => allowed.includes(scope));
  return Arr.isNonEmptyReadonlyArray(kept) ? Option.some(kept) : Option.none();
};
