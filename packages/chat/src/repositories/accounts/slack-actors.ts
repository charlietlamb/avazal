import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toAccountId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { and, asc, eq, ne } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";

export interface SlackActor {
  readonly accountId: ChatAccountId;
  readonly organizationId: string;
  readonly userId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export class SlackActors extends Context.Tag("@avazal/chat/SlackActors")<
  SlackActors,
  {
    readonly resolve: (
      team: ExternalId,
      member: ExternalId
    ) => Effect.Effect<readonly SlackActor[]>;
    readonly conversation: (
      workspaceId: ChatWorkspaceId,
      channel: ExternalId
    ) => Effect.Effect<Option.Option<ConversationId>>;
  }
>() {}

export const SlackActorsLive = Layer.effect(
  SlackActors,
  Effect.map(Database, (db) =>
    SlackActors.of({
      resolve: (team, member) =>
        Effect.promise(() =>
          db
            .select({
              accountId: chatAccount.id,
              organizationId: chatAccount.organizationId,
              userId: chatAccount.userId,
              workspaceId: chatAccount.workspaceId,
            })
            .from(chatWorkspace)
            .innerJoin(
              chatAccount,
              and(
                eq(chatAccount.workspaceId, chatWorkspace.id),
                eq(chatAccount.memberExternalId, member),
                eq(chatAccount.status, "active")
              )
            )
            .where(
              and(
                eq(chatWorkspace.provider, "slack"),
                eq(chatWorkspace.externalId, team),
                ne(chatWorkspace.status, "disconnected")
              )
            )
            .orderBy(asc(chatAccount.createdAt))
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              ...row,
              accountId: toAccountId(row.accountId),
              workspaceId: toWorkspaceId(row.workspaceId),
            }))
          ),
          Effect.withSpan("SlackActors.resolve")
        ),
      conversation: (workspaceId, channel) =>
        Effect.promise(() =>
          db
            .select({ id: chatConversation.id })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, channel)
              )
            )
            .limit(1)
        ).pipe(
          Effect.map((rows) =>
            Option.map(Arr.head(rows), (row) => toConversationId(row.id))
          ),
          Effect.withSpan("SlackActors.conversation")
        ),
    })
  )
);
