import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import type { ProviderNotVisible } from "@avazal/schema/providers/errors";
import { Array as Arr, Context, Effect, Layer, Option, Order } from "effect";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import type { SyncAccount, SyncWorkspace } from "../sync-store";
import { type ConversationKinds, DirectoryStore } from "./directory-store";

export const ROSTER_CHUNK = 100;

const byConversation = Order.mapInput(
  Order.string,
  (pair: { readonly conversationId: string }) => pair.conversationId
);

export interface RosterStart {
  readonly after?: ExternalId | undefined;
  readonly offset?: number | undefined;
}

const remainingPairs = <A extends { readonly conversationId: ExternalId }>(
  sorted: readonly A[],
  { after, offset }: RosterStart
): readonly A[] =>
  after === undefined
    ? sorted.slice(offset ?? 0)
    : sorted.filter((pair) => pair.conversationId > after);

export interface DirectorySyncShape {
  readonly rosters: (
    workspace: SyncWorkspace,
    accounts: readonly SyncAccount[],
    start: RosterStart
  ) => Effect.Effect<Option.Option<ExternalId>, SyncError>;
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
    const queries = yield* DirectoryStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;

    const conversationsOf = (
      accounts: readonly SyncAccount[],
      kinds: ConversationKinds
    ) =>
      queries
        .heldConversations(
          accounts.map((account) => account.id),
          kinds
        )
        .pipe(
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
      queries
        .unknownOrgs(workspace.id, workspace.externalId)
        .pipe(
          Effect.map((orgIds) => orgIds.map((orgId) => toExternalId(orgId)))
        );

    const optional = <A>(
      label: string,
      effect: Effect.Effect<A, ChatProviderError | ProviderNotVisible>
    ): Effect.Effect<void, ChatProviderError> =>
      effect.pipe(
        Effect.asVoid,
        Effect.catchTags({
          Transient: (error) =>
            Effect.logWarning(`chat ${label} skipped`, error.reason),
          ProviderNotVisible: (error) =>
            Effect.logInfo(`chat ${label} not visible`, error.reason),
        })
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
      start: RosterStart
    ) =>
      Effect.gen(function* () {
        const pairs = remainingPairs(yield* rosterPairs(accounts), start);
        const chunk = pairs.slice(0, ROSTER_CHUNK);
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
        const last = chunk.at(-1);
        return pairs.length > ROSTER_CHUNK && last !== undefined
          ? Option.some(last.conversationId)
          : Option.none();
      }).pipe(
        Effect.withSpan("DirectorySync.rosters"),
        Effect.annotateLogs({ workspaceId: workspace.id, ...start })
      );

    return DirectorySync.of({ rosters, sync });
  })
);
