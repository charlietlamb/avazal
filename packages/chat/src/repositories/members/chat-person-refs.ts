import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import { chatAccount, chatMember, chatWorkspace } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { toExternalId, toWorkspaceId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import {
  type RefKey,
  type RefOf,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { slackMemberUrl } from "@avazal/schema/refs/parsers/slack";
import { and, eq, inArray } from "drizzle-orm";
import { Effect } from "effect";
import type { Db } from "../db/tx";
import { ownedBy } from "../db/viewer";
import { ChatMembers } from "../sealing/sealed-tables";

const traced = tracedQuery("ChatPersonRefs");

export const resolvePersonRefs = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  refs: readonly RefOf<"ChatMember">[]
) =>
  Effect.gen(function* () {
    if (refs.length === 0) {
      return new Map<RefKey, ObjectSummary>();
    }
    const rows = yield* traced("members")(() =>
      db
        .selectDistinct({
          workspaceId: chatMember.workspaceId,
          externalId: chatMember.externalId,
          name: chatMember.name,
          displayName: chatMember.displayName,
          team: chatWorkspace.externalId,
        })
        .from(chatMember)
        .innerJoin(
          chatAccount,
          eq(chatAccount.workspaceId, chatMember.workspaceId)
        )
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatMember.workspaceId))
        .where(
          and(
            ownedBy(viewer),
            inArray(
              chatMember.externalId,
              refs.map((ref) => ref.member)
            )
          )
        )
    );
    const members = yield* sealed.open(ChatMembers, rows);
    return new Map(
      refs.flatMap((ref) => {
        const row = members.find((member) => member.externalId === ref.member);
        return row === undefined
          ? []
          : [
              [
                refKey(ref),
                {
                  _tag: "Person",
                  url: slackMemberUrl(row.team, row.externalId),
                  title: row.displayName ?? row.name,
                  workspaceId: toWorkspaceId(row.workspaceId),
                  memberId: toExternalId(row.externalId),
                } satisfies ObjectSummary,
              ] as const,
            ];
      })
    );
  }).pipe(Effect.withSpan("ChatPersonRefs.resolve"));
