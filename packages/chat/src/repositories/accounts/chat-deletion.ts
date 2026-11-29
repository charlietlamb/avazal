import { Keyring } from "@avazal/crypto/keys/keyring";
import { chatScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import {
  account as authAccount,
  chatAccount,
  chatActivityDone,
  chatBotGrant,
  chatConversation,
  chatDraft,
  chatLater,
  chatMembership,
  chatOperation,
  chatScheduledMetadata,
  chatThreadState,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ExternalId,
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import {
  and,
  eq,
  inArray,
  isNull,
  ne,
  notExists,
  type SQL,
  sql,
} from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";

import { accountSourcesOf } from "../../domain/status-moves";
import { appendChatEvents } from "../chat-events";
import type { Tx } from "../db/tx";

const departureEvents = (
  accountId: ChatAccountId,
  memberId: ExternalId,
  memberships: readonly { readonly conversationId: string }[],
  deleted: readonly { readonly id: string }[]
): ChatFeedEvent[] => {
  const gone = new Set(deleted.map((conversation) => conversation.id));
  return [
    { _tag: "member.changed", memberId },
    ...memberships
      .filter(({ conversationId }) => !gone.has(conversationId))
      .map(
        ({ conversationId }): ChatFeedEvent => ({
          _tag: "membership.changed",
          conversationId: toConversationId(conversationId),
          accountId,
        })
      ),
  ];
};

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

const deleteBotCredentials = async (tx: Tx, where: SQL) => {
  const owned = await tx
    .select({ id: authAccount.id })
    .from(chatBotGrant)
    .innerJoin(
      chatAccount,
      and(
        eq(chatAccount.id, chatBotGrant.installerAccountId),
        eq(chatAccount.organizationId, chatBotGrant.organizationId)
      )
    )
    .innerJoin(
      authAccount,
      and(
        eq(authAccount.id, chatBotGrant.authAccountId),
        eq(authAccount.userId, chatAccount.userId),
        eq(authAccount.providerId, "slack-connect")
      )
    )
    .where(where);
  await tx.delete(chatBotGrant).where(where);
  if (owned.length) {
    await tx.delete(authAccount).where(
      and(
        inArray(
          authAccount.id,
          owned.map((row) => row.id)
        ),
        eq(authAccount.providerId, "slack-connect"),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(chatBotGrant)
            .where(eq(chatBotGrant.authAccountId, authAccount.id))
        ),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(chatAccount)
            .where(eq(chatAccount.authAccountId, authAccount.id))
        )
      )
    );
  }
};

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
        Effect.promise(() =>
          db.transaction(async (tx) => {
            await deleteBotCredentials(
              tx,
              eq(chatBotGrant.workspaceId, workspaceId)
            );
            const deleted = await tx
              .delete(chatWorkspace)
              .where(eq(chatWorkspace.id, workspaceId))
              .returning({ id: chatWorkspace.id });
            return { ...EMPTY, workspaces: deleted.length };
          })
        ).pipe(Effect.tap(() => destroyKeys(workspaceId)))
      ).pipe(Effect.annotateLogs({ workspaceId }));

    const revokeAccount = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const revoked = yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [account] = await tx
              .update(chatAccount)
              .set({ status: "revoked", updatedAt: now })
              .where(
                and(
                  eq(chatAccount.id, accountId),
                  inArray(chatAccount.status, accountSourcesOf("revoked"))
                )
              )
              .returning({
                memberId: chatAccount.memberExternalId,
                organizationId: chatAccount.organizationId,
                workspaceId: chatAccount.workspaceId,
              });
            if (account === undefined) {
              return { report: EMPTY, deletedWorkspace: undefined };
            }
            await tx
              .delete(chatScheduledMetadata)
              .where(eq(chatScheduledMetadata.accountId, accountId));
            await tx
              .delete(chatOperation)
              .where(eq(chatOperation.accountId, accountId));
            await deleteBotCredentials(
              tx,
              eq(chatBotGrant.installerAccountId, accountId)
            );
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
              .returning({ conversationId: chatMembership.conversationId });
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
            if (remaining !== undefined) {
              await appendChatEvents(
                tx,
                {
                  organizationId: account.organizationId,
                  workspaceId: toWorkspaceId(account.workspaceId),
                },
                departureEvents(
                  accountId,
                  toExternalId(account.memberId),
                  memberships,
                  conversations
                ),
                now
              );
            }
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
