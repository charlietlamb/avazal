import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Effect } from "effect";

const SEARCH_SCOPE = "search";

export const searchKeys = (orgId: string) =>
  Effect.flatMap(Keyring, (keyring) =>
    keyring.forScope(ledgerScope(SEARCH_SCOPE, orgId))
  ).pipe(Effect.orDie);
