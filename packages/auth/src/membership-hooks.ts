import { getCurrentAuthContext } from "@better-auth/core/context";
import { APIError } from "better-auth/api";
import type { OrganizationOptions } from "better-auth/plugins";
import type { MemberLifecycleShape } from "./member-lifecycle";

const refuseSelf = async (target: { readonly userId: string }) => {
  const { context } = await getCurrentAuthContext();
  if (context.session?.user.id === target.userId) {
    throw new APIError("FORBIDDEN", {
      code: "SELF_MEMBERSHIP_EDIT",
      message: "You can't change your own membership",
    });
  }
};

export const membershipHooks = (lifecycle: MemberLifecycleShape) =>
  ({
    beforeUpdateMemberRole: ({ member }) => refuseSelf(member),
    beforeRemoveMember: ({ member }) => refuseSelf(member),
    beforeAcceptInvitation: ({ invitation, user }) =>
      lifecycle.refuseExisting(invitation, user),
    afterAddMember: ({ member }) => lifecycle.joined(member),
    afterAcceptInvitation: ({ member }) => lifecycle.joined(member),
    afterRemoveMember: ({ member }) => lifecycle.gone(member),
  }) satisfies OrganizationOptions["organizationHooks"];
