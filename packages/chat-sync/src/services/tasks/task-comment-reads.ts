import type { ChatWriteError } from "@avazal/chat/domain/errors";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import type {
  ChatAccountId,
  ChatWorkspaceId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Cache, Duration, Effect, Equal, Fiber, Hash } from "effect";

export class TaskCommentRead implements Equal.Equal {
  readonly id: string;
  readonly fetch: Effect.Effect<TaskThread, ChatWriteError>;

  constructor(
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId,
    fileId: ExternalId,
    itemId: ExternalId,
    cursor: string | undefined,
    fetch: Effect.Effect<TaskThread, ChatWriteError>
  ) {
    this.id = JSON.stringify([workspaceId, accountId, fileId, itemId, cursor]);
    this.fetch = fetch;
  }

  [Equal.symbol](that: Equal.Equal): boolean {
    return that instanceof TaskCommentRead && that.id === this.id;
  }

  [Hash.symbol](): number {
    return Hash.string(this.id);
  }
}

export const makeTaskCommentReads = Effect.gen(function* () {
  const inflight = yield* Cache.make({
    capacity: 1000,
    timeToLive: Duration.zero,
    lookup: (key: TaskCommentRead) => Effect.exit(key.fetch),
  });
  return (key: TaskCommentRead) =>
    Effect.flatMap(
      Effect.forkDaemon(
        inflight.get(key).pipe(
          Effect.tap((result) =>
            inflight.invalidateWhen(key, (current) => current === result)
          ),
          Effect.flatten
        )
      ),
      Fiber.join
    );
});
