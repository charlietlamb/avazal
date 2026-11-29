import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import {
  AgentId,
  Guest,
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";

const ORG = OrganizationId.make("org_a");

export const memberOf = (
  userId: string,
  role: OrganizationRole = "member"
): Member =>
  Member.make({
    userId: UserId.make(userId),
    organizationId: ORG,
    memberId: MemberId.make(`mem_${userId}`),
    role,
  });

export const agentOf = (
  userId: string,
  scopes: readonly [AgentScope, ...AgentScope[]]
): Member => ({
  ...memberOf(userId),
  agent: {
    agentId: AgentId.make(`agid_${userId}`),
    credential: "api_key",
    name: "agent",
    scopes,
  },
});

export const guestOf = (userId: string): Guest =>
  Guest.make({ userId: UserId.make(userId) });
