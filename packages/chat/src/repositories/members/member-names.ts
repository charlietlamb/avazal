import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatMember } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq } from "drizzle-orm";
import { Cache, Context, Duration, Effect, Layer } from "effect";
import { ChatMembers } from "../sealing/sealed-tables";

const MEMBER_NAMES_TTL = Duration.seconds(30);
const WORKSPACES_CACHED = 1000;

export interface MemberName {
  readonly displayName: string | null;
  readonly externalId: string;
  readonly name: string;
}

export interface MemberNamesShape {
  readonly invalidate: (workspaceId: ChatWorkspaceId) => Effect.Effect<void>;
  readonly of: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<readonly MemberName[]>;
}

export class MemberNames extends Context.Tag("@avazal/chat/MemberNames")<
  MemberNames,
  MemberNamesShape
>() {}

export const MemberNamesLive = Layer.effect(
  MemberNames,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const cache = yield* Cache.make({
      capacity: WORKSPACES_CACHED,
      timeToLive: MEMBER_NAMES_TTL,
      lookup: (workspaceId: ChatWorkspaceId) =>
        Effect.promise(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
              name: chatMember.name,
              displayName: chatMember.displayName,
            })
            .from(chatMember)
            .where(
              and(
                eq(chatMember.workspaceId, workspaceId),
                eq(chatMember.isDeleted, false)
              )
            )
        ).pipe(
          Effect.flatMap((rows) => sealed.open(ChatMembers, rows)),
          Effect.map((rows) =>
            rows.map(
              (row): MemberName => ({
                externalId: row.externalId,
                name: row.name,
                displayName: row.displayName,
              })
            )
          ),
          Effect.withSpan("MemberNames.load")
        ),
    });
    return MemberNames.of({
      of: (workspaceId) => cache.get(workspaceId),
      invalidate: (workspaceId) => cache.invalidate(workspaceId),
    });
  })
);
