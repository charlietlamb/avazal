import { Keyring } from "@avazal/crypto/keyring";
import { chatScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatActivityDone,
  chatConversation,
  chatDraft,
  chatLater,
  chatMembership,
  chatThreadState,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { and, eq, isNull, ne, notExists, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";

export interface DeletionReport {
  readonly accounts: number;
  readonly activityDone: number;
  readonly conversations: number;
  readonly drafts: number;
  readonly later: number;
  readonly memberships: number;
  readonly threadStates: number;
  readonly workspaces: number;
}

const EMPTY: DeletionReport = {
  accounts: 0,
  conversations: 0,
  drafts: 0,
  activityDone: 0,
  later: 0,
  memberships: 0,
  threadStates: 0,
  workspaces: 0,
};

export interface ChatDeletionShape {
  readonly deleteWorkspace: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<DeletionReport>;
  readonly revokeAccount: (
    accountId: ChatAccountId
  ) => Effect.Effect<DeletionReport>;
}

export class ChatDeletion extends Context.Tag("@avazal/chat/ChatDeletion")<
  ChatDeletion,
  ChatDeletionShape
>() {}

const logged = (name: string, report: Effect.Effect<DeletionReport>) =>
  report.pipe(
    Effect.tap((counts) =>
      Effect.logInfo("chat data deleted").pipe(
        Effect.annotateLogs({ ...counts })
      )
    ),
    Effect.withSpan(`ChatDeletion.${name}`)
  );

export const ChatDeletionLive = Layer.effect(
  ChatDeletion,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* Keyring;

    const destroyKeys = (workspaceId: string) =>
      Effect.asVoid(keyring.destroy(chatScope(workspaceId)));

    const deleteWorkspace = (workspaceId: ChatWorkspaceId) =>
      logged(
        "deleteWorkspace",
        Effect.promise(async () => {
          const deleted = await db
            .delete(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId))
            .returning({ id: chatWorkspace.id });
          return { ...EMPTY, workspaces: deleted.length };
        }).pipe(Effect.tap(() => destroyKeys(workspaceId)))
      ).pipe(Effect.annotateLogs({ workspaceId }));

    const revokeAccount = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const revoked = yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [account] = await tx
              .update(chatAccount)
              .set({ status: "revoked", updatedAt: now })
              .where(eq(chatAccount.id, accountId))
              .returning({ workspaceId: chatAccount.workspaceId });
            if (account === undefined) {
              return { report: EMPTY, deletedWorkspace: undefined };
            }
            const threadStates = await tx
              .delete(chatThreadState)
              .where(eq(chatThreadState.accountId, accountId))
              .returning({ accountId: chatThreadState.accountId });
            const drafts = await tx
              .delete(chatDraft)
              .where(eq(chatDraft.accountId, accountId))
              .returning({ accountId: chatDraft.accountId });
            const activityDone = await tx
              .delete(chatActivityDone)
              .where(eq(chatActivityDone.accountId, accountId))
              .returning({ accountId: chatActivityDone.accountId });
            const later = await tx
              .delete(chatLater)
              .where(eq(chatLater.accountId, accountId))
              .returning({ accountId: chatLater.accountId });
            const memberships = await tx
              .delete(chatMembership)
              .where(eq(chatMembership.accountId, accountId))
              .returning({ accountId: chatMembership.accountId });
            const conversations = await tx
              .delete(chatConversation)
              .where(
                and(
                  eq(chatConversation.workspaceId, account.workspaceId),
                  notExists(
                    tx
                      .select({ one: sql`1` })
                      .from(chatMembership)
                      .innerJoin(
                        chatAccount,
                        eq(chatAccount.id, chatMembership.accountId)
                      )
                      .where(
                        and(
                          eq(
                            chatMembership.conversationId,
                            chatConversation.id
                          ),
                          isNull(chatMembership.leftAt),
                          ne(chatAccount.status, "revoked")
                        )
                      )
                  )
                )
              )
              .returning({ id: chatConversation.id });
            const [remaining] = await tx
              .select({ id: chatAccount.id })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.workspaceId, account.workspaceId),
                  ne(chatAccount.status, "revoked")
                )
              )
              .limit(1);
            const workspaces =
              remaining === undefined
                ? await tx
                    .delete(chatWorkspace)
                    .where(eq(chatWorkspace.id, account.workspaceId))
                    .returning({ id: chatWorkspace.id })
                : [];
            const report: DeletionReport = {
              accounts: 1,
              conversations: conversations.length,
              drafts: drafts.length,
              activityDone: activityDone.length,
              later: later.length,
              memberships: memberships.length,
              threadStates: threadStates.length,
              workspaces: workspaces.length,
            };
            return {
              report,
              deletedWorkspace:
                workspaces.length > 0 ? account.workspaceId : undefined,
            };
          })
        );
        if (revoked.deletedWorkspace !== undefined) {
          yield* destroyKeys(revoked.deletedWorkspace);
        }
        return revoked.report;
      }).pipe(
        (report) => logged("revokeAccount", report),
        Effect.annotateLogs({ accountId })
      );

    return ChatDeletion.of({ deleteWorkspace, revokeAccount });
  })
);
