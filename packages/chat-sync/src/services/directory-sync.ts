import type { ChangePage } from "@avazal/chat/chat-provider";
import type { ChatProviderError } from "@avazal/chat/errors";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMembership,
  chatOrg,
} from "@avazal/db/schema";
import { ExternalId } from "@avazal/schema/chat-ids";
import { and, eq, isNotNull, isNull, ne, notExists, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { ProviderAccess, type SyncError } from "./provider-access";
import type { SyncAccount, SyncWorkspace } from "./sync-store";

const toExternalId = Schema.decodeSync(ExternalId);

export interface DirectorySyncShape {
  readonly sync: (
    workspace: SyncWorkspace,
    account: SyncAccount
  ) => Effect.Effect<void, SyncError>;
}

export class DirectorySync extends Context.Tag(
  "@avazal/chat-sync/DirectorySync"
)<DirectorySync, DirectorySyncShape>() {}

export const DirectorySyncLive = Layer.effect(
  DirectorySync,
  Effect.gen(function* () {
    const db = yield* Database;
    const access = yield* ProviderAccess;

    const groupConversations = (account: SyncAccount) =>
      Effect.promise(() =>
        db
          .select({ externalId: chatConversation.externalId })
          .from(chatMembership)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(
            and(
              eq(chatMembership.accountId, account.id),
              isNull(chatMembership.leftAt),
              eq(chatConversation.kind, "group")
            )
          )
      ).pipe(
        Effect.map((rows) => rows.map((row) => toExternalId(row.externalId)))
      );

    const unknownOrgs = (workspace: SyncWorkspace) =>
      Effect.promise(() =>
        db
          .selectDistinct({ orgId: chatMember.orgExternalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspace.id),
              isNotNull(chatMember.orgExternalId),
              ne(chatMember.orgExternalId, workspace.externalId),
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(chatOrg)
                  .where(
                    and(
                      eq(chatOrg.workspaceId, chatMember.workspaceId),
                      eq(chatOrg.externalId, chatMember.orgExternalId)
                    )
                  )
              )
            )
          )
      ).pipe(
        Effect.map((rows) =>
          rows.flatMap((row) =>
            row.orgId === null ? [] : [toExternalId(row.orgId)]
          )
        )
      );

    const optional = <A>(
      label: string,
      effect: Effect.Effect<A, ChatProviderError>
    ): Effect.Effect<void, ChatProviderError> =>
      effect.pipe(
        Effect.asVoid,
        Effect.catchTag("Transient", (error) =>
          Effect.logWarning(`chat ${label} skipped`, error.reason)
        )
      );

    const sync = (workspace: SyncWorkspace, account: SyncAccount) =>
      Effect.gen(function* () {
        const apply = (page: ChangePage) =>
          access.apply(workspace.id, page.changes);
        const groups = yield* groupConversations(account);
        const orgs = yield* unknownOrgs(workspace);
        yield* access.asAccount(workspace, account.id, (session) =>
          Effect.gen(function* () {
            yield* optional(
              "usergroups",
              Effect.flatMap(session.listUsergroups(), apply)
            );
            yield* Effect.forEach(
              groups,
              (conversationId) =>
                optional(
                  "group members",
                  Effect.flatMap(
                    session.conversationMembers(conversationId),
                    apply
                  )
                ),
              { discard: true }
            );
            yield* Effect.forEach(
              orgs,
              (orgId) =>
                optional("org", Effect.flatMap(session.teamInfo(orgId), apply)),
              { discard: true }
            );
          })
        );
      }).pipe(
        Effect.withSpan("DirectorySync.sync"),
        Effect.annotateLogs({ workspaceId: workspace.id })
      );

    return DirectorySync.of({ sync });
  })
);
