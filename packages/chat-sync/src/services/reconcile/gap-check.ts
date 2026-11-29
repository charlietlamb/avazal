import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import type {
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
} from "@avazal/schema/chat/ids";
import { Context, Duration, Effect, Layer, Option } from "effect";
import { ChatJobs } from "../chat-jobs";
import { makeDueKeys } from "../due-keys";
import { SyncStore, type SyncWorkspace } from "../sync-store";

const OPENED_EVERY = Duration.seconds(5);
const ACTIVE_CONVERSATION_EVERY = Duration.seconds(20);
const ACTIVE_WORKSPACE_EVERY = Duration.seconds(6);
const SETTLE = Duration.seconds(2);

export interface GapCheckShape {
  readonly active: (
    workspace: SyncWorkspace,
    conversationIds: readonly ConversationId[]
  ) => Effect.Effect<void>;
  readonly opened: (
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId
  ) => Effect.Effect<void>;
}

export class GapCheck extends Context.Tag("@avazal/chat-sync/GapCheck")<
  GapCheck,
  GapCheckShape
>() {}

export const GapCheckLive = Layer.effect(
  GapCheck,
  Effect.gen(function* () {
    const jobs = yield* ChatJobs;
    const store = yield* SyncStore;
    const { forProvider } = yield* ChatProviders;
    const openedDue = yield* makeDueKeys(OPENED_EVERY);
    const conversationDue = yield* makeDueKeys(ACTIVE_CONVERSATION_EVERY);
    const workspaceDue = yield* makeDueKeys(ACTIVE_WORKSPACE_EVERY);

    const throttled = (provider: ChatProviderId) =>
      forProvider(provider).pipe(
        Effect.map((found) => found.historyThrottled),
        Effect.orElseSucceed(() => true)
      );

    const reconcile = (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId
    ) =>
      jobs
        .enqueue({ _tag: "ChatReconcile", workspaceId, conversationId }, SETTLE)
        .pipe(Effect.ignoreLogged);

    const opened = (
      workspaceId: ChatWorkspaceId,
      conversationId: ConversationId
    ) =>
      Effect.gen(function* () {
        if (!(yield* openedDue(conversationId))) {
          return;
        }
        const workspace = yield* store
          .workspace(workspaceId)
          .pipe(Effect.orElseSucceed(() => Option.none()));
        if (
          Option.isNone(workspace) ||
          (yield* throttled(workspace.value.provider))
        ) {
          return;
        }
        yield* reconcile(workspaceId, conversationId);
      }).pipe(Effect.withSpan("GapCheck.opened"));

    const active = (
      workspace: SyncWorkspace,
      conversationIds: readonly ConversationId[]
    ) =>
      Effect.gen(function* () {
        if (
          conversationIds.length === 0 ||
          (yield* throttled(workspace.provider))
        ) {
          return;
        }
        for (const conversationId of conversationIds) {
          if (!(yield* conversationDue(conversationId))) {
            continue;
          }
          if (!(yield* workspaceDue(workspace.id))) {
            return;
          }
          yield* reconcile(workspace.id, conversationId);
        }
      }).pipe(Effect.withSpan("GapCheck.active"));

    return GapCheck.of({ active, opened });
  })
);
