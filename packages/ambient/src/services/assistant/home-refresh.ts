import type { UserId } from "@avazal/schema/principal";
import { Effect } from "effect";
import { AmbientQueue } from "../../ports/ambient-queue";

export const refreshHomes = (userIds: readonly UserId[]) =>
  userIds.length === 0
    ? Effect.void
    : Effect.flatMap(AmbientQueue, (queue) =>
        queue.enqueue(
          userIds.map((userId) => ({ _tag: "RefreshHome" as const, userId }))
        )
      ).pipe(Effect.withSpan("refreshHomes"));

export const refreshHomesAfterWrite = (userIds: readonly UserId[]) =>
  refreshHomes(userIds).pipe(
    Effect.catchTag("JobQueueError", (error) =>
      Effect.logError("home refresh not enqueued after a write", error).pipe(
        Effect.annotateLogs({ users: userIds.length })
      )
    )
  );
