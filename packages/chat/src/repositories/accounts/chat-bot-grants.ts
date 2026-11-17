import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatBotGrant,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, eq, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { ConnectionIdentity } from "../../ports/chat-provider-types";
import type { Viewer } from "../db/viewer";

interface LinkedBot {
  readonly authAccountId: string;
  readonly identity: ConnectionIdentity;
  readonly userId: string;
}
interface BotGrant {
  readonly authAccountId: string;
  readonly installerMemberId: string;
  readonly providerAccountId: string;
  readonly providerId: string;
  readonly scope: string | null;
  readonly userId: string;
}
export interface BotCredential {
  readonly providerAccountId: string;
  readonly providerId: string;
  readonly userId: string;
}

const otherGrant = alias(chatBotGrant, "other_grant");
const otherAccount = alias(chatAccount, "other_account");
const disconnectingAccount = alias(chatAccount, "disconnecting_account");
const disconnectingWorkspace = alias(chatWorkspace, "disconnecting_workspace");
const otherWorkspace = alias(chatWorkspace, "other_workspace");

export class ChatBotGrants extends Context.Tag("@avazal/chat/ChatBotGrants")<
  ChatBotGrants,
  {
    readonly link: (
      linked: LinkedBot,
      organizationId: string
    ) => Effect.Effect<boolean>;
    readonly find: (viewer: Viewer) => Effect.Effect<Option.Option<BotGrant>>;
    readonly orphanedBy: (
      installerAccountId: string
    ) => Effect.Effect<readonly BotCredential[]>;
    readonly remove: (authAccountId: string) => Effect.Effect<void>;
  }
>() {}

export const ChatBotGrantsLive = Layer.effect(
  ChatBotGrants,
  Effect.gen(function* () {
    const db = yield* Database;
    return ChatBotGrants.of({
      link: (linked, organizationId) =>
        Effect.gen(function* () {
          const [installer] = yield* Effect.promise(() =>
            db
              .select({ id: chatAccount.id, workspaceId: chatWorkspace.id })
              .from(chatAccount)
              .innerJoin(
                chatWorkspace,
                eq(chatWorkspace.id, chatAccount.workspaceId)
              )
              .where(
                and(
                  eq(chatAccount.organizationId, organizationId),
                  eq(chatAccount.userId, linked.userId),
                  eq(chatAccount.status, "active"),
                  eq(chatAccount.memberExternalId, linked.identity.memberId),
                  eq(chatWorkspace.provider, "slack"),
                  eq(
                    chatWorkspace.externalId,
                    linked.identity.workspaceExternalId
                  )
                )
              )
          );
          if (!installer) {
            return false;
          }
          const [existing] = yield* Effect.promise(() =>
            db
              .select()
              .from(chatBotGrant)
              .where(eq(chatBotGrant.authAccountId, linked.authAccountId))
          );
          if (existing && existing.organizationId !== organizationId) {
            return false;
          }
          const updatedAt = new Date(yield* Clock.currentTimeMillis);
          yield* Effect.promise(() =>
            db
              .insert(chatBotGrant)
              .values({
                workspaceId: installer.workspaceId,
                organizationId,
                installerAccountId: installer.id,
                authAccountId: linked.authAccountId,
                updatedAt,
              })
              .onConflictDoUpdate({
                target: chatBotGrant.workspaceId,
                set: {
                  installerAccountId: installer.id,
                  authAccountId: linked.authAccountId,
                  updatedAt,
                },
              })
          );
          return true;
        }).pipe(Effect.withSpan("ChatBotGrants.link")),
      find: (viewer) =>
        Effect.promise(async () => {
          const [grant] = await db
            .select({
              authAccountId: account.id,
              userId: account.userId,
              providerId: account.providerId,
              providerAccountId: account.accountId,
              scope: account.scope,
              installerMemberId: chatAccount.memberExternalId,
            })
            .from(chatBotGrant)
            .innerJoin(account, eq(account.id, chatBotGrant.authAccountId))
            .innerJoin(
              chatAccount,
              and(
                eq(chatAccount.id, chatBotGrant.installerAccountId),
                eq(chatAccount.userId, account.userId),
                eq(chatAccount.workspaceId, chatBotGrant.workspaceId)
              )
            )
            .where(
              and(
                eq(chatBotGrant.workspaceId, viewer.workspace.id),
                eq(
                  chatBotGrant.organizationId,
                  viewer.workspace.organizationId
                ),
                eq(account.providerId, "slack-connect")
              )
            );
          return Option.fromNullable(grant);
        }).pipe(Effect.withSpan("ChatBotGrants.find")),
      orphanedBy: (installerAccountId) =>
        Effect.promise(() =>
          db
            .selectDistinct({
              userId: account.userId,
              providerId: account.providerId,
              providerAccountId: account.accountId,
            })
            .from(chatBotGrant)
            .innerJoin(account, eq(account.id, chatBotGrant.authAccountId))
            .innerJoin(
              disconnectingAccount,
              eq(disconnectingAccount.workspaceId, chatBotGrant.workspaceId)
            )
            .innerJoin(
              disconnectingWorkspace,
              eq(disconnectingWorkspace.id, disconnectingAccount.workspaceId)
            )
            .where(
              and(
                eq(disconnectingAccount.id, installerAccountId),
                eq(account.providerId, "slack-connect"),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(otherAccount)
                    .where(
                      and(
                        eq(otherAccount.workspaceId, chatBotGrant.workspaceId),
                        ne(otherAccount.id, installerAccountId),
                        ne(otherAccount.status, "revoked")
                      )
                    )
                ),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(otherGrant)
                    .innerJoin(
                      otherWorkspace,
                      eq(otherWorkspace.id, otherGrant.workspaceId)
                    )
                    .where(
                      and(
                        eq(otherWorkspace.provider, "slack"),
                        eq(
                          otherWorkspace.externalId,
                          disconnectingWorkspace.externalId
                        ),
                        ne(otherGrant.workspaceId, chatBotGrant.workspaceId)
                      )
                    )
                ),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(chatAccount)
                    .where(eq(chatAccount.authAccountId, account.id))
                )
              )
            )
        ).pipe(
          Effect.withSpan("ChatBotGrants.orphanedBy"),
          Effect.annotateLogs({ installerAccountId })
        ),
      remove: (authAccountId) =>
        Effect.promise(() =>
          db
            .delete(chatBotGrant)
            .where(eq(chatBotGrant.authAccountId, authAccountId))
        ).pipe(Effect.asVoid, Effect.withSpan("ChatBotGrants.remove")),
    });
  })
);
