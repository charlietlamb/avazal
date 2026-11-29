import { Database } from "@avazal/db/client";
import { agentIdentity, member } from "@avazal/db/schema";
import {
  parseOrganizationRole,
  permits,
} from "@avazal/schema/access/org-permissions";
import type { AgentIdentityId } from "@avazal/schema/agents/identity";
import { and, asc, eq, ne } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";
import type { IdentityOwner } from "./agent-identities";
import { encodeTransfer } from "./agent-identity-rows";

const heirOf = (leaving: IdentityOwner, actorUserId: string | null) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ userId: member.userId, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, leaving.organizationId),
            ne(member.userId, leaving.userId)
          )
        )
        .orderBy(asc(member.createdAt))
    )
  ).pipe(
    Effect.map((members) => {
      const admins = members.filter((found) =>
        permits(parseOrganizationRole(found.role), { agent: ["manage"] })
      );
      return Option.fromNullable(
        admins.find((admin) => admin.userId === actorUserId) ?? admins[0]
      ).pipe(Option.map((admin) => admin.userId));
    })
  );

export const transferOrgIdentities = Effect.fn("IdentityTransfer.transfer")(
  function* (leaving: IdentityOwner, actorUserId: string | null) {
    const db = yield* Database;
    const heir = yield* heirOf(leaving, actorUserId);
    if (Option.isNone(heir)) {
      return [];
    }
    const updatedAt = new Date(yield* Clock.currentTimeMillis);
    const transfer = encodeTransfer({
      fromUserId: leaving.userId,
      byNewOwner: heir.value === actorUserId,
      at: updatedAt,
    });
    const moved = yield* Effect.promise(() =>
      db
        .update(agentIdentity)
        .set({ ownerUserId: heir.value, transfer, updatedAt })
        .where(
          and(
            eq(agentIdentity.organizationId, leaving.organizationId),
            eq(agentIdentity.ownerUserId, leaving.userId),
            eq(agentIdentity.scope, "org")
          )
        )
        .returning({ id: agentIdentity.id })
    );
    if (moved.length > 0) {
      yield* Effect.logInfo("org identities transferred").pipe(
        Effect.annotateLogs({ toUserId: heir.value, count: moved.length })
      );
    }
    return moved.map((row) => row.id as AgentIdentityId);
  },
  (effect, leaving) =>
    Effect.annotateLogs(effect, {
      organizationId: leaving.organizationId,
      userId: leaving.userId,
    })
);
