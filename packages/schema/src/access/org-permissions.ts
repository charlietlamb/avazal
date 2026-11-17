import {
  createAccessControl,
  type RoleAuthorizeRequest,
} from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
} from "better-auth/plugins/organization/access";
import { Context, Schema } from "effect";

export const OrganizationRole = Schema.Literal("owner", "admin", "member");
export type OrganizationRole = typeof OrganizationRole.Type;

export const statements = {
  ...defaultStatements,
  billing: ["read", "manage"],
  connection: ["connect", "disconnect"],
  share: ["shareOrgWide", "revokeAny"],
  agent: ["manage"],
  audit: ["read"],
  chatImport: ["manage"],
} as const;

export const ac = createAccessControl(statements);
export type OrgPermission = RoleAuthorizeRequest<typeof statements>;

export class RequiredPermission extends Context.Tag(
  "@avazal/schema/RequiredPermission"
)<RequiredPermission, OrgPermission>() {}

export class AnyMember extends Context.Tag("@avazal/schema/AnyMember")<
  AnyMember,
  true
>() {}

export const roles = {
  member: ac.newRole({ ...memberAc.statements, share: ["shareOrgWide"] }),
  admin: ac.newRole({
    ...adminAc.statements,
    billing: ["read"],
    connection: ["connect", "disconnect"],
    share: ["shareOrgWide", "revokeAny"],
    agent: ["manage"],
    audit: ["read"],
    chatImport: ["manage"],
  }),
  owner: ac.newRole(statements),
} as const satisfies Record<OrganizationRole, unknown>;

export const permits = (
  role: OrganizationRole,
  wanted: OrgPermission
): boolean => roles[role].authorize(wanted).success;

const ROLE_STRENGTH: readonly OrganizationRole[] = ["owner", "admin", "member"];

export const parseOrganizationRole = (stored: string): OrganizationRole => {
  const parsed = stored.split(",").map((role) => role.trim());
  return ROLE_STRENGTH.find((role) => parsed.includes(role)) ?? "member";
};
