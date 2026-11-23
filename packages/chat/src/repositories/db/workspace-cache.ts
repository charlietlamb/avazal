import { DatabaseConfig } from "@avazal/db/config";
import { listenChannels } from "@avazal/db/listen";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { type SQL, sql } from "drizzle-orm";
import {
  Cache,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  PubSub,
  Runtime,
  Schema,
  type Scope,
  Stream,
} from "effect";

const WORKSPACE_CACHE_TTL = Duration.hours(1);
const WORKSPACES_CACHED = 1000;
const NOTICE_IDS = 100;
const WORKSPACE_CACHE_CHANNEL = "chat_workspace_cache";

const Changed = Schema.TaggedStruct("Changed", {
  origin: Schema.String,
  cache: Schema.String,
  workspaceId: ChatWorkspaceId,
  ids: Schema.NullOr(Schema.Array(Schema.String)),
});
const ChangedNotice = Schema.parseJson(Changed);
const encodeNotice = Schema.encodeSync(ChangedNotice);
const decodeNotice = Schema.decodeUnknownOption(ChangedNotice);

type Signal = typeof Changed.Type | { readonly _tag: "Resync" };

export class WorkspaceCacheSync extends Context.Tag(
  "@avazal/chat/WorkspaceCacheSync"
)<
  WorkspaceCacheSync,
  {
    readonly announce: (
      cache: string,
      workspaceId: ChatWorkspaceId,
      ids: readonly string[]
    ) => readonly SQL[];
    readonly signals: Effect.Effect<Stream.Stream<Signal>, never, Scope.Scope>;
  }
>() {}

export const WorkspaceCacheSyncLive = Layer.scoped(
  WorkspaceCacheSync,
  Effect.gen(function* () {
    const config = yield* DatabaseConfig;
    const origin = yield* Effect.sync(() => crypto.randomUUID());
    const hub = yield* PubSub.unbounded<Signal>();
    const runtime = yield* Effect.runtime<never>();
    yield* listenChannels({
      url: config.url,
      channels: [WORKSPACE_CACHE_CHANNEL],
      label: "workspace cache",
      onNotification: (_, payload) =>
        Option.match(decodeNotice(payload), {
          onNone: () => undefined,
          onSome: (notice) =>
            notice.origin === origin
              ? undefined
              : Runtime.runFork(runtime)(PubSub.publish(hub, notice)),
        }),
      onReconnect: PubSub.publish(hub, { _tag: "Resync" }),
    });
    return WorkspaceCacheSync.of({
      announce: (cache, workspaceId, ids) =>
        ids.length === 0
          ? []
          : [
              sql`SELECT pg_notify(${WORKSPACE_CACHE_CHANNEL}, ${encodeNotice({
                _tag: "Changed",
                origin,
                cache,
                workspaceId,
                ids: ids.length > NOTICE_IDS ? null : ids,
              })})`,
            ],
      signals: Effect.map(PubSub.subscribe(hub), Stream.fromQueue),
    });
  })
);

interface Keyed {
  readonly externalId: string;
}

export interface WorkspaceCache<A extends Keyed> {
  readonly announce: (
    workspaceId: ChatWorkspaceId,
    ids: readonly string[]
  ) => readonly SQL[];
  readonly of: (workspaceId: ChatWorkspaceId) => Effect.Effect<readonly A[]>;
  readonly patch: (
    workspaceId: ChatWorkspaceId,
    changed: readonly A[],
    removed?: readonly string[]
  ) => Effect.Effect<void>;
}

const patchRows = <A extends Keyed>(
  rows: readonly A[],
  changed: readonly A[],
  removed: readonly string[] = []
): A[] => {
  const replaced = new Set([
    ...changed.map((row) => row.externalId),
    ...removed,
  ]);
  return [...rows.filter((row) => !replaced.has(row.externalId)), ...changed];
};

export const workspaceCache = <A extends Keyed>(
  name: string,
  load: (
    workspaceId: ChatWorkspaceId,
    ids?: readonly string[]
  ) => Effect.Effect<readonly A[]>
): Effect.Effect<WorkspaceCache<A>, never, WorkspaceCacheSync | Scope.Scope> =>
  Effect.gen(function* () {
    const sync = yield* WorkspaceCacheSync;
    const lock = yield* Effect.makeSemaphore(1);
    const cache = yield* Cache.make({
      capacity: WORKSPACES_CACHED,
      timeToLive: WORKSPACE_CACHE_TTL,
      lookup: (workspaceId: ChatWorkspaceId) =>
        load(workspaceId).pipe(Effect.withSpan(`${name}.load`)),
    });
    const patch: WorkspaceCache<A>["patch"] = (
      workspaceId,
      changed,
      removed = []
    ) =>
      changed.length + removed.length === 0
        ? Effect.void
        : Effect.flatMap(
            cache.getOption(workspaceId),
            Option.match({
              onNone: () => Effect.void,
              onSome: (rows) =>
                cache.set(workspaceId, patchRows(rows, changed, removed)),
            })
          ).pipe(lock.withPermits(1), Effect.withSpan(`${name}.patch`));
    const reload = (workspaceId: ChatWorkspaceId, ids: readonly string[]) =>
      Effect.flatMap(cache.contains(workspaceId), (cached) =>
        cached
          ? Effect.flatMap(load(workspaceId, ids), (rows) =>
              patch(workspaceId, rows, ids)
            )
          : Effect.void
      ).pipe(
        Effect.catchAllCause(() => cache.invalidate(workspaceId)),
        Effect.withSpan(`${name}.reload`)
      );
    const apply = (signal: Signal) => {
      if (signal._tag === "Resync") {
        return cache.invalidateAll;
      }
      if (signal.cache !== name) {
        return Effect.void;
      }
      return signal.ids === null
        ? cache.invalidate(signal.workspaceId)
        : reload(signal.workspaceId, signal.ids);
    };
    yield* Effect.forkScoped(Stream.runForEach(yield* sync.signals, apply));
    return {
      announce: (workspaceId, ids) => sync.announce(name, workspaceId, ids),
      of: (workspaceId) => cache.get(workspaceId),
      patch,
    };
  });
