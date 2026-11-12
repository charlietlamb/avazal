import { Data } from "effect";
import type { AgentScope } from "./agent-scopes";
import type { AgentIdentity, AgentIdentityId, IdentityDraft } from "./identity";

export const DEFAULT_IDENTITY_SCOPES: readonly AgentScope[] = [
  "chat:read",
  "chat:write",
  "search:read",
];

export type IdentityPick = Data.TaggedEnum<{
  Use: { readonly identity: AgentIdentity };
  Create: { readonly name: string; readonly handle: string };
  Ask: { readonly identities: readonly AgentIdentity[] };
}>;

export const IdentityPick = Data.taggedEnum<IdentityPick>();

const CLIENT_PERSONAS: Record<string, string> = {
  "claude-code": "Claude",
  claude: "Claude",
  codex: "Codex",
  cursor: "Cursor",
  windsurf: "Windsurf",
  zed: "Zed",
};

const FALLBACK_PERSONA = "Agent";

export const personaNameOf = (client: string) =>
  CLIENT_PERSONAS[client.toLowerCase()] ?? FALLBACK_PERSONA;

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
  avatarUrl: null,
  instructions: "",
  permissions: [...DEFAULT_IDENTITY_SCOPES],
  reach: { _tag: "Owner" },
  audience: "owner",
});
