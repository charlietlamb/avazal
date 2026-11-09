import type { MessagePage, ThreadPage } from "@avazal/schema/chat/api/read";
import { Clock, Context, Effect, Layer, Option, Ref } from "effect";
import { ChatJobs } from "../chat-jobs";
import { SyncStore } from "../sync-store";

const NUDGE_EVERY_MS = 60_000;

export interface HistoryNudgeShape {
  readonly afterRead: (page: MessagePage) => Effect.Effect<void>;
  readonly afterThread: (page: ThreadPage) => Effect.Effect<void>;
}

export class HistoryNudge extends Context.Tag("@avazal/chat-sync/HistoryNudge")<
  HistoryNudge,
  HistoryNudgeShape
>() {}

export const HistoryNudgeLive = Layer.effect(
  HistoryNudge,
  Effect.gen(function* () {
    const jobs = yield* ChatJobs;
    const store = yield* SyncStore;
    const lastNudged = yield* Ref.make(new Map<string, number>());

    const due = (key: string) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(lastNudged, (nudged) => {
          const last = nudged.get(key);
          if (last !== undefined && now - last < NUDGE_EVERY_MS) {
            return [false, nudged] as const;
          }
          return [true, new Map(nudged).set(key, now)] as const;
        })
      );

    const afterRead = (page: MessagePage) =>
      Effect.gen(function* () {
        const { conversation } = page;
        if (!(page.backfilling && (yield* due(conversation.id)))) {
          return;
        }
        yield* jobs
          .enqueue({
            _tag: "ChatHistoryStep",
            workspaceId: conversation.workspaceId,
            conversationId: conversation.id,
          })
          .pipe(Effect.ignoreLogged);
      }).pipe(
        Effect.withSpan("HistoryNudge.afterRead"),
        Effect.annotateLogs({ conversationId: page.conversation.id })
      );

    // The desktop import can't add replies sent after a channel went live, and
    // web-only users have no desktop at all, so the server fetches the thread.
    const afterThread = (page: ThreadPage) =>
      Effect.gen(function* () {
        const { root } = page;
        if (
          !(
            page.missingReplies &&
            (yield* due(`${root.conversationId}:${root.id}`))
          )
        ) {
          return;
        }
        const conversation = yield* store
          .conversation(root.conversationId)
          .pipe(Effect.orElseSucceed(() => Option.none()));
        if (Option.isNone(conversation)) {
          return;
        }
        yield* jobs
          .enqueue({
            _tag: "ChatFetchReplies",
            workspaceId: conversation.value.workspaceId,
            conversationId: conversation.value.externalId,
            rootId: root.id,
          })
          .pipe(Effect.ignoreLogged);
      }).pipe(
        Effect.withSpan("HistoryNudge.afterThread"),
        Effect.annotateLogs({ conversationId: page.root.conversationId })
      );

    return HistoryNudge.of({ afterRead, afterThread });
  })
);
