import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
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
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

export const ORG = OrganizationId.make("org_access_a");
export const OTHER_ORG = OrganizationId.make("org_access_b");

const EPOCH = new Date(0);

export const memberOf = (
  userId: string,
  role: OrganizationRole = "member",
  organizationId: OrganizationId = ORG
): Member =>
  Member.make({
    userId: UserId.make(userId),
    organizationId,
    memberId: MemberId.make(`mem_${organizationId}_${userId}`),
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

export const seedMembers = (members: readonly Member[]) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const organizations = [...new Set(members.map((m) => m.organizationId))];
      await db
        .insert(organization)
        .values(
          organizations.map((id) => ({
            id,
            name: id,
            slug: id,
            createdAt: EPOCH,
          }))
        )
        .onConflictDoNothing();
      await db
        .insert(user)
        .values(
          [...new Set(members.map((m) => m.userId))].map((id) => ({
            id,
            name: id,
            email: `${id}@example.com`,
            emailVerified: true,
            createdAt: EPOCH,
            updatedAt: EPOCH,
          }))
        )
        .onConflictDoNothing();
      await db
        .insert(member)
        .values(
          members.map((m) => ({
            id: m.memberId,
            organizationId: m.organizationId,
            userId: m.userId,
            role: m.role,
            createdAt: EPOCH,
          }))
        )
        .onConflictDoNothing();
    })
  );

export const removeMember = (removed: Member) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .delete(member)
        .where(
          and(
            eq(member.id, removed.memberId),
            eq(member.organizationId, removed.organizationId)
          )
        )
    )
  );
