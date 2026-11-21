import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatAccount,
  chatLater,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  toAccountId,
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Session } from "@avazal/schema/principal";
import { and, eq, gt, inArray, isNull, lte, min } from "drizzle-orm";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import type { Db } from "../db/tx";
import { ownedBy, type Viewer } from "../db/viewer";
import { hydrateMessages, loadMembers } from "../hydrate/hydrate";
import { type MessageRef, speakerName } from "./notice-lookups";

export interface DueReminder {
  readonly author: string;
  readonly message: ChatMessage | null;
  readonly ref: MessageRef;
  readonly remindAt: Date;
}

export const viewersFor = async (
  db: Db,
  session: Session
): Promise<readonly Viewer[]> => {
  const rows = await db
    .select({
      accountId: chatAccount.id,
      scope: chatAccount.scope,
      memberId: chatAccount.memberExternalId,
      workspace: chatWorkspace,
    })
    .from(chatAccount)
    .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
    .where(ownedBy(session));
  return rows.map((row) => ({
    accountId: toAccountId(row.accountId),
    memberId: toExternalId(row.memberId),
    workspace: row.workspace,
    scope: row.scope,
  }));
};

const dueRows = (db: Db, viewer: Viewer, after: Date, now: Date) =>
  db
    .select()
    .from(chatLater)
    .where(
      and(
        eq(chatLater.accountId, viewer.accountId),
        eq(chatLater.state, "in_progress"),
        gt(chatLater.remindAt, after),
        lte(chatLater.remindAt, now)
      )
    )
    .orderBy(chatLater.remindAt);

export const nextReminderAt = async (
  db: Db,
  viewers: readonly Viewer[],
  after: Date
) => {
  if (viewers.length === 0) {
    return null;
  }
  const [row] = await db
    .select({ at: min(chatLater.remindAt) })
    .from(chatLater)
    .where(
      and(
        inArray(
          chatLater.accountId,
          viewers.map((viewer) => viewer.accountId)
        ),
        eq(chatLater.state, "in_progress"),
        gt(chatLater.remindAt, after)
      )
    );
  return row?.at ?? null;
};

export const dueReminders = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  after: Date,
  now: Date
): Effect.Effect<readonly DueReminder[]> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() => dueRows(db, viewer, after, now));
    if (rows.length === 0) {
      return [];
    }
    const messageRows = yield* Effect.promise(() =>
      db
        .select()
        .from(chatMessage)
        .where(
          and(
            isNull(chatMessage.deletedAt),
            keyed(
              [chatMessage.conversationId, chatMessage.externalId],
              rows.map((row) => [row.conversationId, row.messageId])
            )
          )
        )
    );
    const messages = yield* hydrateMessages(
      db,
      sealed,
      viewer.accountId,
      messageRows
    );
    const members = yield* loadMembers(
      db,
      sealed,
      toWorkspaceId(viewer.workspace.id),
      messages.flatMap((message) =>
        message.author._tag === "Member" ? [message.author.memberId] : []
      )
    );
    const names = new Map(
      members.map((member) => [member.externalId, member.name])
    );
    const byKey = new Map(
      messages.map((message) => [
        messageKey(message.conversationId, message.id),
        message,
      ])
    );
    return rows.flatMap((row): DueReminder[] => {
      if (row.remindAt === null) {
        return [];
      }
      const message =
        byKey.get(messageKey(row.conversationId, row.messageId)) ?? null;
      const author =
        message === null ? "a message" : speakerName(message, names);
      return [
        {
          author,
          message,
          remindAt: row.remindAt,
          ref: {
            conversationId: toConversationId(row.conversationId),
            messageId: toExternalId(row.messageId),
          },
        },
      ];
    });
  });
