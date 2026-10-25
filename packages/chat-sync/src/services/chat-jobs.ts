import { createHash } from "node:crypto";
import { type ChatJob, chatGroupOf, encodeChatJob } from "@avazal/chat/jobs";
import { Transient } from "@avazal/google-sync/errors";
import { JobQueue } from "@avazal/jobs";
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

const deduplicationId = (body: string, nowMillis: number) =>
  createHash("sha256").update(`${body}:${nowMillis}`).digest("hex");

export const ChatJobsLive = Layer.effect(
  ChatJobs,
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    return ChatJobs.of({
      enqueue: (job, delay = Duration.zero) =>
        Effect.gen(function* () {
          const body = encodeChatJob(job);
          yield* queue.send({
            groupId: chatGroupOf(job),
            deduplicationId: deduplicationId(
              body,
              yield* Clock.currentTimeMillis
            ),
            body,
            delaySeconds: Duration.toSeconds(delay),
          });
        }).pipe(
          Effect.mapError((error) => new Transient({ reason: error.reason })),
          Effect.withSpan("ChatJobs.enqueue"),
          Effect.annotateLogs({ group: chatGroupOf(job), job: job._tag })
        ),
    });
  })
);
