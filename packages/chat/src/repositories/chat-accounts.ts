import { Database } from "@avazal/db/client";
import {
  CHAT_WORKSPACE_RESOURCE,
  chatAccount,
  chatSyncState,
  chatWorkspace,
} from "@avazal/db/schema";
import { makeBrandedId } from "@avazal/ids";
import type { ChatAccountStatus, WorkspaceStatus } from "@avazal/schema/chat";
import {
  ChatAccountId,
  type ChatProviderId,
  ChatWorkspaceId,
  type ExternalId,
} from "@avazal/schema/chat-ids";
import { Clock, Context, Effect, Layer, Schema } from "effect";

const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);

export interface WorkspaceInput {
  readonly domain: string | null;
  readonly externalId: ExternalId;
  readonly iconUrl: string | null;
  readonly name: string;
  readonly organizationId: string;
  readonly plan: "free" | "paid" | null;
  readonly provider: ChatProviderId;
  readonly status: WorkspaceStatus;
}

export interface AccountInput {
  readonly authAccountId: string | null;
  readonly memberExternalId: ExternalId;
  readonly organizationId: string;
  readonly scope: string | null;
  readonly status: ChatAccountStatus;
  readonly userId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface ChatAccountsShape {
  readonly upsertAccount: (input: AccountInput) => Effect.Effect<ChatAccountId>;
  readonly upsertWorkspace: (
    input: WorkspaceInput
  ) => Effect.Effect<ChatWorkspaceId>;
}

export class ChatAccounts extends Context.Tag("@avazal/chat/ChatAccounts")<
  ChatAccounts,
  ChatAccountsShape
>() {}

export const ChatAccountsLive = Layer.effect(
  ChatAccounts,
  Effect.gen(function* () {
    const db = yield* Database;

    const upsertWorkspace = (input: WorkspaceInput) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const id = yield* makeBrandedId(ChatWorkspaceId, "chws");
        const columns = {
          name: input.name,
          domain: input.domain,
          iconUrl: input.iconUrl,
          plan: input.plan,
          status: input.status,
          updatedAt: now,
        };
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [row] = await tx
              .insert(chatWorkspace)
              .values({
                id,
                organizationId: input.organizationId,
                provider: input.provider,
                externalId: input.externalId,
                createdAt: now,
                ...columns,
              })
              .onConflictDoUpdate({
                target: [
                  chatWorkspace.organizationId,
                  chatWorkspace.provider,
                  chatWorkspace.externalId,
                ],
                set: columns,
              })
              .returning({ id: chatWorkspace.id });
            const workspaceId = toWorkspaceId(row?.id);
            await tx
              .insert(chatSyncState)
              .values({
                workspaceId,
                resource: CHAT_WORKSPACE_RESOURCE,
                organizationId: input.organizationId,
                updatedAt: now,
              })
              .onConflictDoNothing();
            return workspaceId;
          })
        );
      }).pipe(
        Effect.withSpan("ChatAccounts.upsertWorkspace"),
        Effect.annotateLogs({ provider: input.provider })
      );

    const upsertAccount = (input: AccountInput) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const id = yield* makeBrandedId(ChatAccountId, "chac");
        const columns = {
          authAccountId: input.authAccountId,
          memberExternalId: input.memberExternalId,
          scope: input.scope,
          status: input.status,
          updatedAt: now,
        };
        const [row] = yield* Effect.promise(() =>
          db
            .insert(chatAccount)
            .values({
              id,
              organizationId: input.organizationId,
              workspaceId: input.workspaceId,
              userId: input.userId,
              createdAt: now,
              ...columns,
            })
            .onConflictDoUpdate({
              target: [chatAccount.workspaceId, chatAccount.userId],
              set: columns,
            })
            .returning({ id: chatAccount.id })
        );
        return toAccountId(row?.id);
      }).pipe(
        Effect.withSpan("ChatAccounts.upsertAccount"),
        Effect.annotateLogs({ workspaceId: input.workspaceId })
      );

    return { upsertWorkspace, upsertAccount };
  })
);
