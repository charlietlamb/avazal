import { Schema } from "effect";
import { OrganizationId, PersonId } from "./ids";
import { LedgerScope } from "./oauth-scopes";
import { Text } from "./text";

export const Role = Schema.Literal("owner", "admin", "member");
export type Role = typeof Role.Type;

export const Member = Schema.Struct({
  personId: PersonId,
  name: Text(200),
  email: Text(320),
  role: Role,
  image: Schema.optional(Text(2048)),
});
export type Member = typeof Member.Type;

export const MAX_MEMBERS = 500;
export const MAX_APPS = 100;

export const Members = Schema.Struct({
  items: Schema.Array(Member).pipe(Schema.maxItems(MAX_MEMBERS)),
});
export type Members = typeof Members.Type;

export const OrgSettings = Schema.Struct({
  id: OrganizationId,
  name: Text(200),
  logo: Schema.optional(Text(2048)),
  role: Role,
  person: PersonId,
});
export type OrgSettings = typeof OrgSettings.Type;

export const ConnectedApp = Schema.Struct({
  clientId: Text(200),
  name: Text(200),
  scopes: Schema.Array(LedgerScope),
  connectedAt: Schema.optional(Schema.DateTimeUtc),
});
export type ConnectedApp = typeof ConnectedApp.Type;

export const ConnectedApps = Schema.Struct({
  items: Schema.Array(ConnectedApp).pipe(Schema.maxItems(MAX_APPS)),
});
export type ConnectedApps = typeof ConnectedApps.Type;
