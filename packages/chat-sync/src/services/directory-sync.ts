import type { ChangePage } from "@avazal/chat/chat-provider";
import { ChatStore } from "@avazal/chat/chat-store";
import type { ChatProviderError } from "@avazal/chat/errors";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMember,
  chatMembership,
  chatOrg,
} from "@avazal/db/schema";
import { ExternalId } from "@avazal/schema/chat-ids";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  notInArray,
  sql,
} from "drizzle-orm";
import {
  Array as Arr,
  Context,
  Effect,
  Layer,
  Option,
  Order,
  Schema,
} from "effect";
import { ProviderAccess, type SyncError } from "./provider-access";
import type { SyncAccount, SyncWorkspace } from "./sync-store";

const toExternalId = Schema.decodeSync(ExternalId);

export const ROSTER_CHUNK = 100;

const byConversation = Order.mapInput(
  Order.string,
  (pair: { readonly conversationId: string }) => pair.conversationId
);

export interface DirectorySyncShape {
  readonly rosters: (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    offset: number
  ) => Effect.Effect<Option.Option<number>, SyncError>;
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
    const chatStore = yield* ChatStore;

    const conversationsOf = (
      accounts: readonly SyncAccount[],
      kinds: "groups" | "channels"
    ) =>
      Effect.promise(async () =>
        accounts.length === 0
          ? []
          : await db
              .select({
                accountId: chatMembership.accountId,
                externalId: chatConversation.externalId,
              })
              .from(chatMembership)
              .innerJoin(
                chatConversation,
                eq(chatConversation.id, chatMembership.conversationId)
              )
              .where(
                and(
                  inArray(
                    chatMembership.accountId,
                    accounts.map((account) => account.id)
                  ),
                  isNull(chatMembership.leftAt),
                  kinds === "groups"
                    ? eq(chatConversation.kind, "group")
                    : notInArray(chatConversation.kind, ["group", "dm", "self"])
                )
              )
              .orderBy(asc(chatConversation.externalId))
      ).pipe(
        Effect.map((rows) => Map.groupBy(rows, (row) => row.accountId)),
        Effect.map((byAccount) =>
          accounts.map((account) => ({
            account,
            conversationIds: (byAccount.get(account.id) ?? []).map((row) =>
              toExternalId(row.externalId)
            ),
          }))
        )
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
          chatStore.apply(workspace.id, page.changes);
        const [owned] = yield* conversationsOf([account], "groups");
        const groups = owned?.conversationIds ?? [];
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

    const rosterPairs = (accounts: readonly SyncAccount[]) =>
      Effect.map(conversationsOf(accounts, "channels"), (owned) => {
        const covered = new Set<string>();
        const pairs = owned.flatMap(({ account, conversationIds }) =>
          conversationIds.flatMap((conversationId) => {
            if (covered.has(conversationId)) {
              return [];
            }
            covered.add(conversationId);
            return [{ account, conversationId }];
          })
        );
        return Arr.sort(pairs, byConversation);
      });

    const rosters = (
      workspace: SyncWorkspace,
      accounts: readonly SyncAccount[],
      offset: number
    ) =>
      Effect.gen(function* () {
        const pairs = yield* rosterPairs(accounts);
        const chunk = pairs.slice(offset, offset + ROSTER_CHUNK);
        const byAccount = Map.groupBy(chunk, (pair) => pair.account);
        for (const [account, owned] of byAccount) {
          yield* access.asAccount(workspace, account.id, (session) =>
            Effect.forEach(
              owned,
              ({ conversationId }) =>
                optional(
                  "channel members",
                  Effect.flatMap(
                    session.conversationMembers(conversationId),
                    (page) => chatStore.apply(workspace.id, page.changes)
                  )
                ),
              { discard: true }
            )
          );
        }
        const next = offset + ROSTER_CHUNK;
        return next < pairs.length ? Option.some(next) : Option.none();
      }).pipe(
        Effect.withSpan("DirectorySync.rosters"),
        Effect.annotateLogs({ workspaceId: workspace.id, offset })
      );

    return DirectorySync.of({ rosters, sync });
  })
);
