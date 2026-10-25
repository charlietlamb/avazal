import { Keyring } from "@avazal/crypto/keyring";
import { chatScope, orgScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { Effect } from "effect";

export interface ChatKeyring {
  readonly organization: (organizationId: string) => Effect.Effect<ScopeKeys>;
  readonly workspace: (workspaceId: string) => Effect.Effect<ScopeKeys>;
}

export const chatKeyring: Effect.Effect<ChatKeyring, never, Keyring> =
  Effect.map(Keyring, (keyring) => ({
    workspace: (workspaceId) =>
      keyring.forScope(chatScope(workspaceId)).pipe(Effect.orDie),
    organization: (organizationId) =>
      keyring.forScope(orgScope(organizationId)).pipe(Effect.orDie),
  }));
