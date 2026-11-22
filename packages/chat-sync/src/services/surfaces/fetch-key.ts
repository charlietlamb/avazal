import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { type Cache, Effect, Equal, Fiber, Hash } from "effect";

export const sharedGet = <K, A, E>(cache: Cache.Cache<K, A, E>, key: K) =>
  Effect.flatMap(Effect.forkDaemon(cache.get(key)), Fiber.join);

export class FetchKey<A, E> implements Equal.Equal {
  readonly accountId: ChatAccountId;
  readonly fetch: Effect.Effect<A, E>;
  readonly fileId: ExternalId;

  constructor(
    accountId: ChatAccountId,
    fileId: ExternalId,
    fetch: Effect.Effect<A, E>
  ) {
    this.accountId = accountId;
    this.fileId = fileId;
    this.fetch = fetch;
  }

  [Equal.symbol](that: Equal.Equal): boolean {
    return (
      that instanceof FetchKey &&
      that.accountId === this.accountId &&
      that.fileId === this.fileId
    );
  }

  [Hash.symbol](): number {
    return Hash.string(`${this.accountId}:${this.fileId}`);
  }
}
