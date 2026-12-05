import type { KeyScope } from "@avazal/crypto/scopes/scope";
import { Context, type Effect } from "effect";

export class Shredder extends Context.Tag("@avazal/ledger/Shredder")<
  Shredder,
  { readonly shred: (scope: KeyScope) => Effect.Effect<void> }
>() {}
