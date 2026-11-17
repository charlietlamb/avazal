import type { Database } from "@avazal/db/client";
import { chatAccount, chatMembership } from "@avazal/db/schema";
import { reaches } from "@avazal/schema/agents/identity";
import type { Member } from "@avazal/schema/principal";
import { and, eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import type { RunRow } from "./run-rows";

export const visibleRuns = (db: Database["Type"], member: Member) =>
  Effect.gen(function* () {
    const channels =
      member.agent === undefined
        ? []
        : yield* Effect.promise(() =>
            db
              .select({ id: chatMembership.conversationId })
              .from(chatMembership)
              .innerJoin(
                chatAccount,
                eq(chatAccount.id, chatMembership.accountId)
              )
              .where(
                and(
                  eq(chatAccount.organizationId, member.organizationId),
                  eq(chatAccount.userId, member.userId),
                  eq(chatAccount.status, "active"),
                  isNull(chatMembership.leftAt),
                  eq(chatMembership.preview, false)
                )
              )
          );
    const accessible = new Set(channels.map(({ id }) => id));
    return (row: RunRow) => {
      if (row.organizationId !== member.organizationId) {
        return false;
      }
      const own = row.requesterUserId === member.userId;
      if (!own && row.harness === "capy") {
        return false;
      }
      if (member.agent === undefined) {
        return own;
      }
      if (row.source._tag !== "ChatThread") {
        return own && member.agent.identity?.reach._tag !== "Channels";
      }
      return (
        (own || row.bound) &&
        reaches(member.agent.identity?.reach, row.source.conversationId) &&
        accessible.has(row.source.conversationId)
      );
    };
  }).pipe(Effect.withSpan("RunStore.visibleRuns"));
