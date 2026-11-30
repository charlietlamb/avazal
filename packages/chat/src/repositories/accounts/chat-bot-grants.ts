import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatBotGrant,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  type ChatWorkspaceId,
  type ExternalId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { and, eq, isNull, ne, notExists, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Clock, Context, Effect, Layer, Option } from "effect";
import type { BotInspection } from "../../ports/chat-provider";
import type { ConnectionIdentity } from "../../ports/chat-provider-types";
import type { Viewer } from "../db/viewer";

interface LinkedBot {
  readonly authAccountId: string;
  readonly identity: ConnectionIdentity;
  readonly userId: string;
}
interface BotGrant {
  readonly authAccountId: string;
  readonly botUserId: string | null;
  readonly installerMemberId: string;
  readonly providerAccountId: string;
  readonly providerId: string;
  readonly scopes: readonly string[];
  readonly userId: string;
}
export interface WorkspaceBot {
  readonly authAccountId: string;
  readonly botUserId: ExternalId | null;
}
export interface WorkspaceScopes {
  readonly scopes: readonly string[] | null;
  readonly workspaceId: ChatWorkspaceId;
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
    readonly botOf: (
      workspaceId: string
    ) => Effect.Effect<Option.Option<WorkspaceBot>>;
    readonly credentialOf: (
      authAccountId: string
    ) => Effect.Effect<Option.Option<BotCredential>>;
    readonly find: (viewer: Viewer) => Effect.Effect<Option.Option<BotGrant>>;
    readonly forWorkspace: (
      workspaceId: ChatWorkspaceId
    ) => Effect.Effect<Option.Option<BotGrant>>;
    readonly orphanedBy: (
      installerAccountId: string
    ) => Effect.Effect<readonly BotCredential[]>;
    readonly refresh: (
      authAccountId: string,
      inspection: BotInspection
    ) => Effect.Effect<void>;
    readonly remove: (authAccountId: string) => Effect.Effect<void>;
    readonly uninspected: () => Effect.Effect<readonly string[]>;
    readonly scopesIn: (
      organizationId: string
    ) => Effect.Effect<readonly WorkspaceScopes[]>;
  }
>() {}

export const ChatBotGrantsLive = Layer.effect(
  ChatBotGrants,
  Effect.gen(function* () {
    const db = yield* Database;
    const grantWhere = (condition: SQL | undefined) =>
      Effect.promise(async () => {
        const [grant] = await db
          .select({
            authAccountId: account.id,
            userId: account.userId,
            providerId: account.providerId,
            providerAccountId: account.accountId,
            scope: account.scope,
            botUserId: chatBotGrant.botUserId,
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
          .where(and(condition, eq(account.providerId, "slack-connect")));
        return Option.map(
          Option.fromNullable(grant),
          ({ scope, ...found }) => ({
            ...found,
            scopes: scopeList(scope),
          })
        );
      });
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
        grantWhere(
          and(
            eq(chatBotGrant.workspaceId, viewer.workspace.id),
            eq(chatBotGrant.organizationId, viewer.workspace.organizationId)
          )
        ).pipe(Effect.withSpan("ChatBotGrants.find")),
      forWorkspace: (workspaceId) =>
        grantWhere(eq(chatBotGrant.workspaceId, workspaceId)).pipe(
          Effect.withSpan("ChatBotGrants.forWorkspace"),
          Effect.annotateLogs({ workspaceId })
        ),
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
      refresh: (authAccountId, inspection) =>
        Effect.gen(function* () {
          const updatedAt = new Date(yield* Clock.currentTimeMillis);
          yield* Effect.promise(() =>
            db.transaction(async (tx) => {
              await tx
                .update(account)
                .set({ scope: inspection.scopes.join(","), updatedAt })
                .where(eq(account.id, authAccountId));
              await tx
                .update(chatBotGrant)
                .set({ botUserId: inspection.botUserId, updatedAt })
                .where(eq(chatBotGrant.authAccountId, authAccountId));
            })
          );
        }).pipe(
          Effect.withSpan("ChatBotGrants.refresh"),
          Effect.annotateLogs({ authAccountId })
        ),
      credentialOf: (authAccountId) =>
        Effect.promise(() =>
          db
            .select({
              userId: account.userId,
              providerId: account.providerId,
              providerAccountId: account.accountId,
            })
            .from(account)
            .where(eq(account.id, authAccountId))
        ).pipe(
          Effect.map(([row]) => Option.fromNullable(row)),
          Effect.withSpan("ChatBotGrants.credentialOf")
        ),
      scopesIn: (organizationId) =>
        Effect.promise(() =>
          db
            .select({
              workspaceId: chatWorkspace.id,
              grant: chatBotGrant.authAccountId,
              scope: account.scope,
            })
            .from(chatWorkspace)
            .leftJoin(
              chatBotGrant,
              eq(chatBotGrant.workspaceId, chatWorkspace.id)
            )
            .leftJoin(account, eq(account.id, chatBotGrant.authAccountId))
            .where(
              and(
                eq(chatWorkspace.organizationId, organizationId),
                eq(chatWorkspace.provider, "slack")
              )
            )
        ).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              workspaceId: toWorkspaceId(row.workspaceId),
              scopes: row.grant === null ? null : scopeList(row.scope),
            }))
          ),
          Effect.withSpan("ChatBotGrants.scopesIn")
        ),
      uninspected: () =>
        Effect.promise(() =>
          db
            .select({ authAccountId: chatBotGrant.authAccountId })
            .from(chatBotGrant)
            .where(isNull(chatBotGrant.botUserId))
        ).pipe(
          Effect.map((rows) => rows.map((row) => row.authAccountId)),
          Effect.withSpan("ChatBotGrants.uninspected")
        ),
      botOf: (workspaceId) =>
        Effect.promise(() =>
          db
            .select({
              authAccountId: chatBotGrant.authAccountId,
              botUserId: chatBotGrant.botUserId,
            })
            .from(chatBotGrant)
            .where(eq(chatBotGrant.workspaceId, workspaceId))
        ).pipe(
          Effect.map(([row]) =>
            Option.map(Option.fromNullable(row), (found) => ({
              authAccountId: found.authAccountId,
              botUserId:
                found.botUserId === null ? null : toExternalId(found.botUserId),
            }))
          ),
          Effect.withSpan("ChatBotGrants.botOf")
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
