import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type {
  MessageCursor,
  RecentPage,
} from "@avazal/chat/ports/chat-provider-types";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Context, Effect, Layer, Option, Ref } from "effect";
import {
  advanceSeed,
  SEED_PAGE_SIZE,
  SEED_SCREEN,
  type SeedPlan,
  seedDone,
  seedOutcomes,
  startSeed,
} from "../../domain/seed-plan";
import { ChatJobs } from "../chat-jobs";
import { ProviderAccess, type SyncError } from "../connections/provider-access";
import { MemberResolve } from "../directory/member-resolve";
import {
  type SyncAccount,
  type SyncConversation,
  SyncStore,
  type SyncWorkspace,
} from "../sync-store";
import { taskSnapshots } from "../tasks/task-snapshots";
import { SearchStore } from "./search-store";

const WINDOW_PAGES = 3;

interface WindowState {
  readonly done: boolean;
  readonly exhausted: boolean;
  readonly found: number;
  readonly page: number;
}

const FIRST_WINDOW: WindowState = {
  page: 1,
  found: 0,
  exhausted: false,
  done: false,
};

const skipped = (step: string) => (error: { readonly reason: string }) =>
  Effect.logWarning(`chat search ${step} skipped`).pipe(
    Effect.annotateLogs({ reason: error.reason })
  );

export interface SearchBackfillShape {
  readonly backfill: (
    workspaceId: ChatWorkspaceId,
    conversationId: Option.Option<ConversationId>
  ) => Effect.Effect<void, SyncError>;
}

export class SearchBackfill extends Context.Tag(
  "@avazal/chat-sync/SearchBackfill"
)<SearchBackfill, SearchBackfillShape>() {}

export const SearchBackfillLive = Layer.effect(
  SearchBackfill,
  Effect.gen(function* () {
    const store = yield* SyncStore;
    const searches = yield* SearchStore;
    const access = yield* ProviderAccess;
    const chatStore = yield* ChatStore;
    const jobs = yield* ChatJobs;
    const members = yield* MemberResolve;
    const tasks = yield* taskSnapshots;

    const applyPage = (workspace: SyncWorkspace, page: RecentPage) =>
      Effect.all(
        [
          chatStore.apply(workspace.id, page.changes),
          members.afterApply(workspace.id, page.changes),
          tasks.seen(workspace.id, page.changes),
        ],
        { discard: true }
      );

    const runSeed = (
      workspace: SyncWorkspace,
      session: ChatSession,
      start: SeedPlan,
      latest: Ref.Ref<SeedPlan>
    ): Effect.Effect<SeedPlan, ChatProviderError> =>
      Effect.iterate(start, {
        while: (plan) => !seedDone(plan),
        body: (plan) =>
          session
            .recentMessages({
              within: [],
              changeScope: plan.members,
              excluding: plan.excluded,
              before: null,
              count: SEED_PAGE_SIZE,
              page: plan.page,
            })
            .pipe(
              Effect.tap((page) => applyPage(workspace, page)),
              Effect.map((page) => advanceSeed(plan, page)),
              Effect.tap((next) => Ref.set(latest, next))
            ),
      });

    const recordOutcomes = (
      plan: SeedPlan,
      byExternal: ReadonlyMap<ExternalId, SyncConversation>
    ) =>
      Effect.forEach(
        seedOutcomes(plan),
        (outcome) =>
          Option.match(
            Option.fromNullable(byExternal.get(outcome.conversationId)),
            {
              onNone: () => Effect.void,
              onSome: (conversation) =>
                searches.record(conversation.id, {
                  exhausted: outcome.exhausted,
                }),
            }
          ),
        { discard: true }
      );

    const seedAccount = (workspace: SyncWorkspace, account: SyncAccount) =>
      Effect.gen(function* () {
        const conversations = yield* store.accountConversations(account.id);
        const byExternal = new Map(
          conversations.map((conversation) => [
            conversation.externalId,
            conversation,
          ])
        );
        const start = startSeed(
          new Set(byExternal.keys()),
          yield* searches.seededConversations(workspace.id)
        );
        const latest = yield* Ref.make(start);
        const finished = yield* access
          .asAccount(workspace, account.id, (session) =>
            runSeed(workspace, session, start, latest)
          )
          .pipe(
            Effect.tapError(() =>
              Effect.flatMap(Ref.get(latest), (plan) =>
                recordOutcomes(plan, byExternal)
              )
            )
          );
        if (Option.isNone(finished)) {
          return;
        }
        yield* recordOutcomes(finished.value, byExternal);
        yield* searches.markAccountSeeded(account.id);
        yield* Effect.logInfo("chat search seed finished").pipe(
          Effect.annotateLogs({
            accountId: account.id,
            calls: finished.value.calls,
            conversations: finished.value.seen.size,
          })
        );
      });

    const seed = (workspace: SyncWorkspace) =>
      Effect.gen(function* () {
        const accounts = yield* store.activeAccounts(workspace.id);
        yield* Effect.forEach(
          accounts,
          (account) =>
            Effect.flatMap(searches.isAccountSeeded(account.id), (seeded) =>
              seeded ? Effect.void : seedAccount(workspace, account)
            ),
          { discard: true }
        );
      });

    const windowPages = (
      workspace: SyncWorkspace,
      session: ChatSession,
      conversationId: ExternalId,
      before: MessageCursor | null
    ) =>
      Effect.iterate(FIRST_WINDOW, {
        while: (state: WindowState) => !state.done,
        body: (state: WindowState) =>
          session
            .recentMessages({
              within: [conversationId],
              excluding: [],
              before,
              count: SEED_PAGE_SIZE,
              page: state.page,
            })
            .pipe(
              Effect.tap((page) => applyPage(workspace, page)),
              Effect.map((page): WindowState => {
                const found = state.found + page.matches.length;
                const exhausted = state.page >= page.pages;
                return {
                  page: state.page + 1,
                  found,
                  exhausted,
                  done:
                    exhausted ||
                    found >= SEED_SCREEN ||
                    state.page >= WINDOW_PAGES,
                };
              })
            ),
      });

    const window = (workspace: SyncWorkspace, target: SyncConversation) =>
      Effect.gen(function* () {
        const progress = yield* searches.progress(target.id);
        if (Option.isSome(progress) && progress.value.exhausted) {
          return;
        }
        const before = Option.isSome(progress)
          ? Option.getOrNull(yield* searches.oldestStored(target.id))
          : null;
        const result = yield* access.asAccount(
          workspace,
          target.accountId,
          (session) =>
            windowPages(workspace, session, target.externalId, before)
        );
        yield* Option.match(result, {
          onNone: () => Effect.void,
          onSome: (state) =>
            searches.record(target.id, {
              exhausted: state.exhausted,
            }),
        });
      });

    const backfill = (
      workspaceId: ChatWorkspaceId,
      conversationId: Option.Option<ConversationId>
    ) =>
      Effect.gen(function* () {
        const workspace = yield* store.workspace(workspaceId);
        if (Option.isNone(workspace)) {
          return;
        }
        if (Option.isNone(conversationId)) {
          if (workspace.value.importMode === "all") {
            yield* seed(workspace.value).pipe(
              Effect.catchTag("Transient", skipped("seed"))
            );
          }
        } else {
          const target = yield* store.conversation(conversationId.value);
          if (
            Option.isSome(target) &&
            (yield* store.importable(workspaceId, target.value.externalId))
          ) {
            yield* window(workspace.value, target.value).pipe(
              Effect.catchTag("Transient", skipped("window"))
            );
          }
        }
        yield* jobs
          .enqueue({
            _tag: "ChatHistoryStep",
            workspaceId,
            ...Option.match(conversationId, {
              onNone: () => ({}),
              onSome: (id) => ({ conversationId: id }),
            }),
          })
          .pipe(Effect.ignoreLogged);
      }).pipe(
        Effect.withSpan("SearchBackfill.backfill"),
        Effect.annotateLogs({ workspaceId })
      );

    return SearchBackfill.of({ backfill });
  })
);
