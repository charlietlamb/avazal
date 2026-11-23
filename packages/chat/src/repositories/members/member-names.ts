import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatMember } from "@avazal/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import {
  type WorkspaceCache,
  WorkspaceCacheSyncLive,
  workspaceCache,
} from "../db/workspace-cache";
import { ChatMembers } from "../sealing/sealed-tables";

export interface MemberName {
  readonly displayName: string | null;
  readonly externalId: string;
  readonly name: string;
}

export class MemberNames extends Context.Tag("@avazal/chat/MemberNames")<
  MemberNames,
  WorkspaceCache<MemberName>
>() {}

export const MemberNamesLive = Layer.scoped(
  MemberNames,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    return yield* workspaceCache("MemberNames", (workspaceId, ids) =>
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
              eq(chatMember.isDeleted, false),
              ids && inArray(chatMember.externalId, [...ids])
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
        )
      )
    );
  })
).pipe(Layer.provide(WorkspaceCacheSyncLive));
