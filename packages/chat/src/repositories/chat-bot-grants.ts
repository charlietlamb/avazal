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
import type { Viewer } from "./viewer";

interface LinkedBot {
  readonly accountId: string;
  readonly id: string;
  readonly providerId: string;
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
          const [teamId, memberId, ...rest] = linked.accountId.split(":");
          if (
            linked.providerId !== "slack-connect" ||
            !teamId ||
            !memberId ||
            rest.length > 0
          ) {
            return false;
          }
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
                  eq(chatAccount.memberExternalId, memberId),
                  eq(chatWorkspace.provider, "slack"),
                  eq(chatWorkspace.externalId, teamId)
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
              .where(eq(chatBotGrant.authAccountId, linked.id))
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
                authAccountId: linked.id,
                updatedAt,
              })
              .onConflictDoUpdate({
                target: chatBotGrant.workspaceId,
                set: {
                  installerAccountId: installer.id,
                  authAccountId: linked.id,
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
                eq(chatAccount.workspaceId, chatBotGrant.workspaceId),
                eq(chatAccount.status, "active")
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
            .where(
              and(
                eq(chatBotGrant.installerAccountId, installerAccountId),
                eq(account.providerId, "slack-connect"),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(otherGrant)
                    .where(
                      and(
                        eq(otherGrant.authAccountId, account.id),
                        ne(otherGrant.installerAccountId, installerAccountId)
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
