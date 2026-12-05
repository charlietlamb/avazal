import { HttpApiMiddleware, HttpApiSchema } from "@effect/platform";
import { Context, Effect, Schema } from "effect";
import { OrganizationId, PersonId } from "../schema/ids";
import { LedgerScope } from "../schema/oauth-scopes";
import { Role } from "../schema/settings";

export const Credential = Schema.Literal("session", "oauth", "key", "run");
export type Credential = typeof Credential.Type;

export const CallerShape = Schema.Struct({
  orgId: OrganizationId,
  principal: Schema.String,
  person: PersonId,
  role: Role,
  credential: Credential,
  scopes: Schema.Array(LedgerScope),
});
export type CallerShape = typeof CallerShape.Type;

export class Caller extends Context.Tag("@avazal/ledger/Caller")<
  Caller,
  CallerShape
>() {}

const ADMIN_ONLY: readonly LedgerScope[] = ["people:link"];

export const heldScopes = (role: Role): readonly LedgerScope[] =>
  LedgerScope.literals.filter(
    (scope) =>
      scope !== "offline_access" &&
      (role !== "member" || !ADMIN_ONLY.includes(scope))
  );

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
  caller.credential !== "run" &&
  (caller.scopes.includes("ledger:read") ||
    caller.scopes.includes("ledger:write"))
    ? Effect.succeed(caller)
    : Effect.fail(
        new Forbidden({
          hint: "Reading sources needs the ledger:read scope, not a run credential",
        })
      )
);

export const writer = Effect.flatMap(Caller, (caller) =>
  caller.credential !== "run" && caller.scopes.includes("ledger:write")
    ? Effect.succeed(caller)
    : Effect.fail(
        new Forbidden({
          hint: "Managing sources needs the ledger:write scope, not a run credential",
        })
      )
);
