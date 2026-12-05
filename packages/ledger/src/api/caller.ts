import { Context, Schema } from "effect";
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
  sessionId: Schema.optional(Schema.String),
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
