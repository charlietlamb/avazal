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
