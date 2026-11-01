import { HttpApiError, HttpApiMiddleware } from "@effect/platform";
import { Context, Schema } from "effect";
import { OrganizationRole } from "./access/org-permissions";
import { AccessPending, NoOrganization } from "./errors";

const AuthId = <B extends string>(brand: B) =>
  Schema.NonEmptyTrimmedString.pipe(Schema.brand(brand));

export const UserId = AuthId("UserId");
export type UserId = typeof UserId.Type;

export const OrganizationId = AuthId("OrganizationId");
export type OrganizationId = typeof OrganizationId.Type;

export const MemberId = AuthId("MemberId");
export type MemberId = typeof MemberId.Type;

export const Owner = Schema.Struct({
  organizationId: Schema.String,
  userId: Schema.String,
});
export type Owner = typeof Owner.Type;
export type Session = Owner;

export const Member = Schema.TaggedStruct("Member", {
  userId: UserId,
  organizationId: OrganizationId,
  memberId: MemberId,
  role: OrganizationRole,
});
export type Member = typeof Member.Type;

export class CurrentMember extends Context.Tag("@avazal/schema/CurrentMember")<
  CurrentMember,
  Member
>() {}

export class Authentication extends HttpApiMiddleware.Tag<Authentication>()(
  "Authentication",
  {
    failure: Schema.Union(
      HttpApiError.Unauthorized,
      NoOrganization,
      AccessPending
    ),
    provides: CurrentMember,
  }
) {}
