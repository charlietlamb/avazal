import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Cache, Clock, Duration, Effect, Ref } from "../packages/chat-sync/node_modules/effect/dist/esm/index.js";
import { type FetchKey, sharedGet } from "../packages/chat-sync/src/services/surfaces/fetch-key";

const INFLIGHT_CAPACITY = 1000;
const ECHO_MS = 10_000;
const JUST_WRITTEN_MS = 3000;

interface Entry<A> {
  readonly at: number;
  readonly fileId: ExternalId;
  readonly value: A;
}

const idOf = (accountId: ChatAccountId, fileId: ExternalId) =>
  `${accountId}:${fileId}`;

export const makeFreshReads = <A, E>(ttl: Duration.DurationInput) =>
  Effect.gen(function* () {
    const ttlMillis = Duration.toMillis(ttl);
    const inflight = yield* Cache.make({
      capacity: INFLIGHT_CAPACITY,
      lookup: (key: FetchKey<A, E>) => key.fetch,
      timeToLive: Duration.zero,
    });
    const entries = yield* Ref.make(new Map<string, Entry<A>>());
    const versions = yield* Ref.make(new Map<ExternalId, number>());
    const epoch = yield* Ref.make(0);
    const echoes = yield* Ref.make(
      new Map<
        ExternalId,
        { readonly at: number; readonly editor: ExternalId | undefined }
      >()
    );

    const versionOf = (fileId: ExternalId) =>
      Effect.zipWith(
        Ref.get(epoch),
        Ref.get(versions),
        (era, all) => `${era}:${all.get(fileId) ?? 0}`
      );

    const bump = (fileId: ExternalId) =>
      Effect.zipRight(
        Ref.update(versions, (all) =>
          new Map(all).set(fileId, (all.get(fileId) ?? 0) + 1)
        ),
        inflight.invalidateAll
      );

    const live = (all: Map<string, Entry<A>>, now: number) =>
      new Map([...all].filter(([, entry]) => now - entry.at < ttlMillis));

    const read = (key: FetchKey<A, E>, fresh = false) =>
      Effect.gen(function* () {
        const id = idOf(key.accountId, key.fileId);
        const cached = (yield* Ref.get(entries)).get(id);
        const echo = (yield* Ref.get(echoes)).get(key.fileId);
        const now = yield* Clock.currentTimeMillis;
        const justWritten =
          echo !== undefined && now - echo.at < JUST_WRITTEN_MS;
        if (
          cached !== undefined &&
          now - cached.at < ttlMillis &&
          (!fresh || justWritten)
        ) {
          return cached.value;
        }
        const version = yield* versionOf(key.fileId);
        const settled = inflight.invalidate(key);
        const value = yield* sharedGet(inflight, key).pipe(
          Effect.tapBoth({ onFailure: () => settled, onSuccess: () => settled })
        );
        if ((yield* versionOf(key.fileId)) === version) {
          const now = yield* Clock.currentTimeMillis;
          yield* Ref.update(entries, (all) =>
            live(all, now).set(id, { at: now, fileId: key.fileId, value })
          );
        }
        return value;
      });

    const patch = (
      fileId: ExternalId,
      update: (value: A) => A,
      editor?: ExternalId
    ) =>
      Effect.zipRight(
        Effect.zipRight(
          bump(fileId),
          editor === undefined
            ? Effect.void
            : Effect.flatMap(Clock.currentTimeMillis, (at) =>
                Ref.update(echoes, (all) =>
                  new Map(all).set(fileId, { at, editor })
                )
              )
        ),
        Ref.update(
          entries,
          (all) =>
            new Map(
              [...all].map(([id, entry]) => [
                id,
                entry.fileId === fileId
                  ? { ...entry, value: update(entry.value) }
                  : entry,
              ])
            )
        )
      );

    const forget = (fileId: ExternalId) =>
      Effect.all([
        bump(fileId),
        Ref.update(
          entries,
          (all) =>
            new Map([...all].filter(([, entry]) => entry.fileId !== fileId))
        ),
        Ref.update(echoes, (all) => {
          const kept = new Map(all);
          kept.delete(fileId);
          return kept;
        }),
      ]);

    const changed = (fileId: ExternalId, editor: ExternalId | undefined) =>
      Effect.gen(function* () {
        const echo = (yield* Ref.get(echoes)).get(fileId);
        const now = yield* Clock.currentTimeMillis;
        if (
          echo === undefined ||
          echo.editor !== editor ||
          now - echo.at >= ECHO_MS
        ) {
          yield* forget(fileId);
        }
      });

    const forgetAll = Effect.all([
      Ref.update(epoch, (era) => era + 1),
      inflight.invalidateAll,
      Ref.set(entries, new Map()),
      Ref.set(echoes, new Map()),
    ]);

    const seed = (
      accountId: ChatAccountId,
      fileId: ExternalId,
      value: A,
      editor: ExternalId | undefined
    ) =>
      Effect.gen(function* () {
        yield* forget(fileId);
        const at = yield* Clock.currentTimeMillis;
        yield* Ref.update(entries, (all) =>
          live(all, at).set(idOf(accountId, fileId), { at, fileId, value })
        );
        yield* Ref.update(echoes, (all) =>
          new Map(all).set(fileId, { at, editor })
        );
      });

    const prepareSeed = (fileId: ExternalId) => Effect.succeed((accountId: ChatAccountId, value: A, editor: ExternalId | undefined) => seed(accountId, fileId, value, editor).pipe(Effect.as(true)));
    return { changed, forget, forgetAll, patch, read, seed, prepareSeed };
  });
