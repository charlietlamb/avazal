import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatMembership,
  chatMessageFile,
  chatTaskRow,
} from "@avazal/db/schema";
import {
  type ConversationId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { Effect } from "effect";
import type { TaskChanged } from "../../domain/notices/todo-rules";
import type { Db } from "../db/tx";
import type { Viewer } from "../db/viewer";
import { loadMembers } from "../hydrate/hydrate";
import { heldBy } from "../members/membership";
import { ChatConversations } from "../sealing/sealed-tables";
import { taskTitles } from "../tasks/task-rows";

export interface NoticeTodo {
  readonly actor: string;
  readonly change: TaskChanged;
  readonly conversationId: ConversationId;
  readonly listTitle: string;
  readonly onMyList: boolean;
  readonly title: string;
}

const SOMEONE = "Someone";

const heldConversations = (db: Db, viewer: Viewer) =>
  db
    .select({ conversation: chatConversation })
    .from(chatConversation)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatConversation.id),
        heldBy(viewer.accountId)
      )
    )
    .where(eq(chatConversation.workspaceId, viewer.workspace.id));

const sharedIn = (db: Db, viewer: Viewer, fileIds: readonly string[]) =>
  db
    .select({
      fileId: chatMessageFile.fileExternalId,
      conversationId: chatMessageFile.conversationId,
    })
    .from(chatMessageFile)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessageFile.conversationId),
        heldBy(viewer.accountId)
      )
    )
    .where(inArray(chatMessageFile.fileExternalId, [...fileIds]));

const myLists = (db: Db, viewer: Viewer, fileIds: readonly string[]) =>
  db
    .selectDistinct({ fileId: chatTaskRow.fileId })
    .from(chatTaskRow)
    .where(
      and(
        eq(chatTaskRow.workspaceId, viewer.workspace.id),
        inArray(chatTaskRow.fileId, [...fileIds]),
        or(
          eq(chatTaskRow.creatorId, viewer.memberId),
          sql`${viewer.memberId} = any(${chatTaskRow.assigneeIds})`
        )
      )
    );

const rowKey = (fileId: string, itemId: string) => `${fileId}:${itemId}`;

export const loadNoticeTodos = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  changes: readonly TaskChanged[]
): Effect.Effect<readonly NoticeTodo[]> =>
  Effect.gen(function* () {
    if (changes.length === 0) {
      return [];
    }
    const fileIds = [...new Set(changes.map((change) => change.fileId))];
    const [titles, held, shares, mine, members] = yield* Effect.all(
      [
        taskTitles(db, sealed, viewer.workspace.id, changes),
        Effect.flatMap(
          Effect.promise(() => heldConversations(db, viewer)),
          (rows) =>
            sealed.open(
              ChatConversations,
              rows.map((row) => row.conversation)
            )
        ),
        Effect.promise(() => sharedIn(db, viewer, fileIds)),
        Effect.promise(() => myLists(db, viewer, fileIds)),
        loadMembers(
          db,
          sealed,
          toWorkspaceId(viewer.workspace.id),
          changes.flatMap((change) => change.actorId ?? [])
        ),
      ],
      { concurrency: "unbounded" }
    );
    const hostOf = (fileId: string) =>
      held.find((conversation) =>
        conversation.properties.tabs.some((tab) => tab.fileId === fileId)
      )?.id ?? shares.find((share) => share.fileId === fileId)?.conversationId;
    const titled = new Map(
      titles.map((row) => [rowKey(row.fileId, row.itemId), row])
    );
    const names = new Map(
      members.map((member) => [member.externalId, member.name])
    );
    const onMine = new Set(mine.map((row) => row.fileId));
    return changes.flatMap((change) => {
      const row = titled.get(rowKey(change.fileId, change.itemId));
      const host = hostOf(change.fileId);
      return row === undefined || host === undefined
        ? []
        : [
            {
              change,
              actor:
                (change.actorId === null
                  ? undefined
                  : names.get(change.actorId)) ?? SOMEONE,
              conversationId: toConversationId(host),
              listTitle: row.listTitle,
              onMyList: onMine.has(change.fileId),
              title: row.title,
            },
          ];
    });
  }).pipe(Effect.withSpan("NoticeReads.todos"));
