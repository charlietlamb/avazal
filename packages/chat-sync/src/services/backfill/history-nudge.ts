import type { MessagePage } from "@avazal/schema/chat/api/read";
import { Clock, Context, Effect, Layer, Ref } from "effect";
import { ChatJobs } from "../chat-jobs";

const NUDGE_EVERY_MS = 60_000;

export interface HistoryNudgeShape {
  readonly afterRead: (page: MessagePage) => Effect.Effect<void>;
}

export class HistoryNudge extends Context.Tag("@avazal/chat-sync/HistoryNudge")<
  HistoryNudge,
  HistoryNudgeShape
>() {}

export const HistoryNudgeLive = Layer.effect(
  HistoryNudge,
  Effect.gen(function* () {
    const jobs = yield* ChatJobs;
    const lastNudged = yield* Ref.make(new Map<string, number>());

    const due = (conversationId: string) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Ref.modify(lastNudged, (nudged) => {
          const last = nudged.get(conversationId);
          if (last !== undefined && now - last < NUDGE_EVERY_MS) {
            return [false, nudged] as const;
          }
          return [true, new Map(nudged).set(conversationId, now)] as const;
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

    return HistoryNudge.of({ afterRead });
  })
);
