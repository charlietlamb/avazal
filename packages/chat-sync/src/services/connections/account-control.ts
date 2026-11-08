import { ALL_HISTORY, type HistoryDays } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, Effect, Layer, Option } from "effect";
import { BackfillStore } from "../backfill/backfill-store";
import { ChatJobs } from "../chat-jobs";
import { SyncStore } from "../sync-store";

export interface ChatAccountControlShape {
  readonly reimport: (
    workspaceId: ChatWorkspaceId
  ) => Effect.Effect<void, Transient>;
  readonly setHistoryDays: (
    workspaceId: ChatWorkspaceId,
    historyDays: HistoryDays
  ) => Effect.Effect<void, Transient>;
}

export class ChatAccountControl extends Context.Tag(
  "@avazal/chat-sync/ChatAccountControl"
)<ChatAccountControl, ChatAccountControlShape>() {}

const reach = (days: HistoryDays) =>
  days === ALL_HISTORY ? Number.POSITIVE_INFINITY : days;

export const ChatAccountControlLive = Layer.effect(
  ChatAccountControl,
  Effect.gen(function* () {
    const backfills = yield* BackfillStore;
    const jobs = yield* ChatJobs;
    const store = yield* SyncStore;

    const reimport = (workspaceId: ChatWorkspaceId) =>
      backfills
        .reset(workspaceId)
        .pipe(
          Effect.zipRight(
            jobs.enqueue({ _tag: "ChatWorkspaceSync", workspaceId })
          ),
          Effect.withSpan("ChatAccountControl.reimport"),
          Effect.annotateLogs({ workspaceId })
        );

    const setHistoryDays = (
      workspaceId: ChatWorkspaceId,
      historyDays: HistoryDays
    ) =>
      Effect.gen(function* () {
        const before = yield* store.setHistoryDays(workspaceId, historyDays);
        if (
          Option.isNone(before) ||
          reach(historyDays) <= reach(before.value)
        ) {
          return;
        }
        const reopened = yield* backfills.reopen(workspaceId);
        if (reopened > 0) {
          yield* jobs.enqueue({ _tag: "ChatHistoryStep", workspaceId });
        }
      }).pipe(
        Effect.withSpan("ChatAccountControl.setHistoryDays"),
        Effect.annotateLogs({ workspaceId })
      );

    return ChatAccountControl.of({ reimport, setHistoryDays });
  })
);
