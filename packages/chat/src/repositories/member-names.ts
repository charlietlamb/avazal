import { chatScope } from "@avazal/crypto/scope";
import { scopedKeyring } from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { chatMember } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { and, eq } from "drizzle-orm";
import { Cache, Context, Duration, Effect, Layer } from "effect";
import { memberCells, workspaceRowId } from "./sealed-rows";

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
    const keyring = yield* scopedKeyring(chatScope);
    const cache = yield* Cache.make({
      capacity: WORKSPACES_CACHED,
      timeToLive: MEMBER_NAMES_TTL,
      lookup: (workspaceId: ChatWorkspaceId) =>
        Effect.flatMap(keyring.one(workspaceId), (keys) =>
          Effect.promise(async () => {
            const rows = await db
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
              );
            return rows.map(
              (row): MemberName => ({
                externalId: row.externalId,
                ...memberCells.openSome(keys, workspaceRowId(row), {
                  name: row.name,
                  displayName: row.displayName,
                }),
              })
            );
          })
        ).pipe(Effect.withSpan("MemberNames.load")),
    });
    return MemberNames.of({
      of: (workspaceId) => cache.get(workspaceId),
      invalidate: (workspaceId) => cache.invalidate(workspaceId),
    });
  })
);
