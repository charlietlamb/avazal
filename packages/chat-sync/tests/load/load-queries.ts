import { searchPlan } from "@avazal/chat/domain/search/search-plan";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatDirectory } from "@avazal/chat/repositories/members/chat-directory";
import { ChatWorkspaces } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatReaction,
  chatWorkspace,
} from "@avazal/db/schema";
import type { SearchHas } from "@avazal/schema/chat/api/search";
import { type ChatWorkspaceId, toWorkspaceId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { and, eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { CANARY } from "./load-scenarios";

export const workspaceOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatWorkspace.id,
          name: chatWorkspace.name,
          status: chatWorkspace.status,
        })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    const [workspace] = yield* sealed.open(ChatWorkspaces, rows);
    if (workspace === undefined) {
      return yield* Effect.dieMessage("workspace missing");
    }
    return toWorkspaceId(workspace.id);
  });

export const storedIn = (workspaceId: string, channel: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          externalId: chatMessage.externalId,
          deletedAt: chatMessage.deletedAt,
          editedAt: chatMessage.editedAt,
          replyCount: chatMessage.replyCount,
          threadRootId: chatMessage.threadRootId,
        })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatMessage.workspaceId, workspaceId),
            eq(chatConversation.externalId, channel)
          )
        )
    )
  );

export const timesStored = (
  workspaceId: string,
  externalIds: readonly string[]
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const wanted = new Set(externalIds);
    const rows = yield* Effect.promise(() =>
      db
        .select({ externalId: chatMessage.externalId })
        .from(chatMessage)
        .where(eq(chatMessage.workspaceId, workspaceId))
    );
    const counts = new Map<string, number>();
    for (const row of rows) {
      if (wanted.has(row.externalId)) {
        counts.set(row.externalId, (counts.get(row.externalId) ?? 0) + 1);
      }
    }
    return counts;
  });

export const reactionsIn = (workspaceId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          messageId: chatReaction.messageId,
          emoji: chatReaction.emoji,
        })
        .from(chatReaction)
        .where(eq(chatReaction.workspaceId, workspaceId))
    )
  );

export const plaintextRows = Effect.gen(function* () {
  const db = yield* Database;
  const rows = yield* Effect.promise(() =>
    db.execute<{ row: string }>(sql`SELECT t::text AS row FROM chat_messages t`)
  );
  const hex = Buffer.from(CANARY).toString("hex");
  return rows.rows.filter(
    (row) => row.row.includes(CANARY) || row.row.includes(hex)
  ).length;
});

export const searcher = (session: Session, workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const viewer = Option.getOrThrow(
      yield* (yield* ChatLookups).workspaceViewer(session, workspaceId)
    );
    const directory = yield* ChatDirectory;
    const page = (q: string, has?: SearchHas) =>
      directory.search(
        viewer,
        searchPlan({
          workspaceId,
          q,
          type: "messages",
          threads: false,
          sort: "newest",
          limit: 20,
          ...(has === undefined ? {} : { has }),
        })
      );
    const ids = (q: string) =>
      Effect.map(page(q), (found) =>
        found.messages.map((message): string => message.id)
      );
    return { page, ids };
  });

export const sampled = <A>(items: readonly A[], count: number) => {
  const size = Math.min(count, items.length);
  return Array.from(
    { length: size },
    (_, index) => items[Math.floor((index * items.length) / size)]
  ).filter((item): item is A => item !== undefined);
};
