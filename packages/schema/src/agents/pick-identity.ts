import { Data } from "effect";
import type { AgentScope } from "./agent-scopes";
import type { AgentIdentity, AgentIdentityId, IdentityDraft } from "./identity";

export const DEFAULT_IDENTITY_SCOPES: readonly AgentScope[] = [
  "messages:read",
  "messages:write",
  "messages:send",
  "tasks:read",
  "tasks:write",
  "people:read",
  "search:read",
];

export type IdentityPick = Data.TaggedEnum<{
  Use: { readonly identity: AgentIdentity };
  Create: { readonly name: string; readonly handle: string };
  Ask: { readonly identities: readonly AgentIdentity[] };
}>;

export const IdentityPick = Data.taggedEnum<IdentityPick>();

const AGENT_CLIENTS: Record<
  string,
  { readonly label: string; readonly persona: string }
> = {
  "claude-code": { label: "Claude Code", persona: "Claude" },
  claude: { label: "Claude", persona: "Claude" },
  codex: { label: "Codex", persona: "Codex" },
  cursor: { label: "Cursor", persona: "Cursor" },
  windsurf: { label: "Windsurf", persona: "Windsurf" },
  zed: { label: "Zed", persona: "Zed" },
};

const FALLBACK_PERSONA = "Agent";

export const personaNameOf = (client: string) =>
  AGENT_CLIENTS[client.toLowerCase()]?.persona ?? FALLBACK_PERSONA;

export const clientLabelOf = (client: string) =>
  AGENT_CLIENTS[client.toLowerCase()]?.label ?? client;

const handleOf = (name: string) => name.toLowerCase();

export const pickIdentity = (
  client: string,
  identities: readonly AgentIdentity[],
  remembered: AgentIdentityId | undefined
): IdentityPick => {
  const usable = identities.filter((identity) => identity.enabled);
  const name = personaNameOf(client);
  const chosen =
    usable.find((identity) => identity.id === remembered) ??
    (usable.length === 1 ? usable[0] : undefined) ??
    usable.find((identity) => identity.name === name);
  if (chosen !== undefined) {
    return IdentityPick.Use({ identity: chosen });
  }
  return usable.length === 0
    ? IdentityPick.Create({ name, handle: handleOf(name) })
    : IdentityPick.Ask({ identities: usable });
};

export const clientDraft = (name: string, handle: string): IdentityDraft => ({
  name,
  handle,
  instructions: "",
  permissions: [...DEFAULT_IDENTITY_SCOPES],
  reach: { _tag: "Owner" },
  audience: "owner",
});
