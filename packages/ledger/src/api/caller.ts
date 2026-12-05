import { HttpApiMiddleware, HttpApiSchema } from "@effect/platform";
import { Context, Effect, Schema } from "effect";
import type { OrganizationId } from "../schema/ids";
import type { LedgerScope } from "../schema/oauth-scopes";

export class Caller extends Context.Tag("@avazal/ledger/Caller")<
  Caller,
  {
    readonly credential: "key" | "run";
    readonly orgId: OrganizationId;
    readonly principal: string;
    readonly scopes: readonly LedgerScope[];
  }
>() {}

export class Forbidden extends Schema.TaggedError<Forbidden>()(
  "Forbidden",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 401 })
) {}

export class CallerAuth extends HttpApiMiddleware.Tag<CallerAuth>()(
  "@avazal/ledger/CallerAuth",
  { failure: Unauthorized, provides: Caller }
) {}

export const reader = Effect.flatMap(Caller, (caller) =>
  caller.credential === "key" &&
  (caller.scopes.includes("ledger:read") ||
    caller.scopes.includes("ledger:write"))
    ? Effect.succeed(caller)
    : Effect.fail(
        new Forbidden({
          hint: "Reading sources needs a key with the ledger:read scope, not a run credential",
        })
      )
);

export const writer = Effect.flatMap(Caller, (caller) =>
  caller.credential === "key" && caller.scopes.includes("ledger:write")
    ? Effect.succeed(caller)
    : Effect.fail(
        new Forbidden({
          hint: "Managing sources needs a key with the ledger:write scope, not a run credential",
        })
      )
);
