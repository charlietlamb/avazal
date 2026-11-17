import type { ConnectionRef } from "@avazal/auth/connections/connections";
import { Database } from "@avazal/db/client";
import { account, chatAccount } from "@avazal/db/schema";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  toAccountId,
} from "@avazal/schema/chat/ids";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Context, Effect, Layer, Option } from "effect";

export class DisconnectCredentials extends Context.Tag(
  "@avazal/chat-sync/DisconnectCredentials"
)<
  DisconnectCredentials,
  {
    readonly workspaceAccounts: (
      workspaceId: ChatWorkspaceId
    ) => Effect.Effect<readonly ChatAccountId[]>;
    readonly unlinkedToken: (
      authAccountId: string
    ) => Effect.Effect<Option.Option<ConnectionRef>>;
    readonly sharedUser: (accountId: ChatAccountId) => Effect.Effect<boolean>;
    readonly linkedAccounts: (
      authAccountId: string
    ) => Effect.Effect<readonly ChatAccountId[]>;
  }
>() {}

export const DisconnectCredentialsLive = Layer.effect(
  DisconnectCredentials,
  Effect.gen(function* () {
    const db = yield* Database;
    const otherAuth = alias(account, "other_auth");
    return DisconnectCredentials.of({
      linkedAccounts: (authAccountId) =>
        Effect.promise(() =>
          db
            .select({ id: chatAccount.id })
            .from(chatAccount)
            .where(eq(chatAccount.authAccountId, authAccountId))
        ).pipe(
          Effect.map((rows) => rows.map((row) => toAccountId(row.id))),
          Effect.withSpan("DisconnectCredentials.linkedAccounts")
        ),
      workspaceAccounts: (workspaceId) =>
        Effect.promise(() =>
          db
            .select({ id: chatAccount.id })
            .from(chatAccount)
            .where(eq(chatAccount.workspaceId, workspaceId))
        ).pipe(
          Effect.map((rows) => rows.map((row) => toAccountId(row.id))),
          Effect.withSpan("DisconnectCredentials.workspaceAccounts")
        ),
      sharedUser: (accountId) =>
        Effect.promise(async () => {
          const [subject] = await db
            .select({
              providerId: account.providerId,
              providerAccountId: account.accountId,
            })
            .from(chatAccount)
            .innerJoin(account, eq(account.id, chatAccount.authAccountId))
            .where(eq(chatAccount.id, accountId));
          if (!subject) {
            return false;
          }
          const [other] = await db
            .select({ id: chatAccount.id })
            .from(chatAccount)
            .innerJoin(otherAuth, eq(otherAuth.id, chatAccount.authAccountId))
            .where(
              and(
                eq(otherAuth.providerId, subject.providerId),
                eq(otherAuth.accountId, subject.providerAccountId),
                ne(chatAccount.id, accountId),
                ne(chatAccount.status, "revoked")
              )
            )
            .limit(1);
          return other !== undefined;
        }).pipe(Effect.withSpan("DisconnectCredentials.sharedUser")),
      unlinkedToken: (authAccountId) =>
        Effect.promise(async () => {
          const [bot] = await db
            .select({
              userId: account.userId,
              providerId: account.providerId,
              accountId: account.accountId,
            })
            .from(account)
            .where(
              and(
                eq(account.id, authAccountId),
                inArray(account.providerId, ["slack", "slack-connect"])
              )
            );
          if (!bot) {
            return Option.none();
          }
          if (bot.providerId === "slack") {
            const [linked] = await db
              .select({ id: chatAccount.id })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.authAccountId, authAccountId),
                  ne(chatAccount.status, "revoked")
                )
              )
              .limit(1);
            if (linked) {
              return Option.none();
            }
          }
          const [other] = await db
            .select({ id: account.id })
            .from(account)
            .where(
              and(
                eq(account.providerId, bot.providerId),
                ne(account.id, authAccountId),
                bot.providerId === "slack-connect"
                  ? eq(
                      sql`split_part(${account.accountId}, ':', 1)`,
                      bot.accountId.split(":")[0] ?? ""
                    )
                  : eq(account.accountId, bot.accountId)
              )
            )
            .limit(1);
          return other ? Option.none() : Option.some(bot);
        }).pipe(Effect.withSpan("DisconnectCredentials.unlinkedToken")),
    });
  })
);
