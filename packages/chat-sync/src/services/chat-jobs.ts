import {
  type ChatJob,
  chatGroupOf,
  encodeChatJob,
} from "@avazal/chat/domain/jobs";
import { JobQueue } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { Transient } from "@avazal/schema/providers/errors";
import { Clock, Context, Duration, Effect, Layer } from "effect";

export interface ChatJobsShape {
  readonly enqueue: (
    job: ChatJob,
    delay?: Duration.Duration
  ) => Effect.Effect<void, Transient>;
}

export class ChatJobs extends Context.Tag("@avazal/chat-sync/ChatJobs")<
  ChatJobs,
  ChatJobsShape
>() {}

export const REPLIES_DEDUPE_WINDOW = Duration.minutes(10);
const LIST_SNAPSHOT_DEDUPE_WINDOW = Duration.minutes(1);

const windowOf = (nowMillis: number, window: Duration.Duration) =>
  Math.floor(nowMillis / Duration.toMillis(window));

export const deduplicationKey = (job: ChatJob, nowMillis: number) => {
  switch (job._tag) {
    case "ChatIngest":
      return `ingest:${job.workspaceId}:${job.provider}:${job.deliveryId}`;
    case "ChatFetchReplies":
      return `replies:${job.workspaceId}:${job.conversationId}:${job.rootId}:${windowOf(
        nowMillis,
        REPLIES_DEDUPE_WINDOW
      )}`;
    case "ChatSnapshotList":
      return `lists:${job.workspaceId}:${job.fileId}:${windowOf(
        nowMillis,
        LIST_SNAPSHOT_DEDUPE_WINDOW
      )}`;
    default:
      return `${encodeChatJob(job)}:${nowMillis}`;
  }
};

export const stamped = (job: ChatJob, nowMillis: number): ChatJob =>
  (job._tag === "ChatIngest" ||
    job._tag === "ChatReconcile" ||
    job._tag === "ChatFetchReplies") &&
  job.queuedAt === undefined
    ? { ...job, queuedAt: nowMillis }
    : job;

export const ChatJobsLive = Layer.effect(
  ChatJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return ChatJobs.of({
      enqueue: (job, delay = Duration.zero) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const body = encodeChatJob(stamped(job, now));
          yield* queue
            .send({
              groupId: chatGroupOf(job),
              deduplicationId: dedupHash(deduplicationKey(job, now)),
              body,
              delaySeconds: Duration.toSeconds(delay),
            })
            .pipe(
              job._tag === "ChatIngest"
                ? Effect.withSpan("ChatIngest.queueSend", {
                    attributes: {
                      deliveryId: job.deliveryId,
                      workspaceId: job.workspaceId,
                      queuedAt: job.queuedAt ?? now,
                    },
                  })
                : (effect) => effect
            );
        }).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason })),
          Effect.withSpan("ChatJobs.enqueue"),
          Effect.annotateLogs({ group: chatGroupOf(job), job: job._tag })
        ),
    });
  })
);
