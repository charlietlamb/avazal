import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import { canManageOrganization } from "@avazal/schema/organization";

export const ROLE_LABELS: Record<OrganizationRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const INVITE_ROLES = ["member", "admin"] as const;

export type InviteRole = (typeof INVITE_ROLES)[number];

export interface MemberAccess {
  readonly canRemove: boolean;
  readonly roleOptions: readonly OrganizationRole[];
}

const LOCKED: MemberAccess = { canRemove: false, roleOptions: [] };

export const memberAccess = ({
  me,
  myRole,
  target,
}: {
  readonly me: string;
  readonly myRole: OrganizationRole;
  readonly target: { readonly role: OrganizationRole; readonly userId: string };
}): MemberAccess => {
  if (target.userId === me || !canManageOrganization(myRole)) {
    return LOCKED;
  }
  if (target.role === "owner" && myRole !== "owner") {
    return LOCKED;
  }
  return {
    canRemove: true,
    roleOptions:
      myRole === "owner" ? ["owner", "admin", "member"] : ["admin", "member"],
  };
};
