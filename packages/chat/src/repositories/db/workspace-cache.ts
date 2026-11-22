import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Cache, Duration, Effect, Option } from "effect";

const WORKSPACE_CACHE_TTL = Duration.hours(1);
const WORKSPACES_CACHED = 1000;

interface Keyed {
  readonly externalId: string;
}

export interface WorkspaceCache<A extends Keyed> {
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
  lookup: (workspaceId: ChatWorkspaceId) => Effect.Effect<readonly A[]>
): Effect.Effect<WorkspaceCache<A>> =>
  Effect.map(
    Cache.make({
      capacity: WORKSPACES_CACHED,
      timeToLive: WORKSPACE_CACHE_TTL,
      lookup: (workspaceId: ChatWorkspaceId) =>
        lookup(workspaceId).pipe(Effect.withSpan(`${name}.load`)),
    }),
    (cache) => ({
      of: (workspaceId) => cache.get(workspaceId),
      patch: (workspaceId, changed, removed = []) =>
        changed.length + removed.length === 0
          ? Effect.void
          : Effect.flatMap(
              cache.getOption(workspaceId),
              Option.match({
                onNone: () => Effect.void,
                onSome: (rows) =>
                  cache.set(workspaceId, patchRows(rows, changed, removed)),
              })
            ).pipe(Effect.withSpan(`${name}.patch`)),
    })
  );
