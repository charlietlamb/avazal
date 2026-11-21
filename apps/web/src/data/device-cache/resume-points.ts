import type {
  DehydratedState,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";

const CLAIM_MS = 15_000;

type Dehydrated = DehydratedState["queries"][number];

export interface ResumePoint {
  readonly since: number;
  readonly through: number;
}

export interface SavedResume extends ResumePoint {
  readonly hashes: readonly string[];
  readonly scope: string;
}

interface Tracked extends ResumePoint {
  readonly covers: (queryKey: QueryKey) => boolean;
}

const tracked = new Map<string, Tracked>();
const restored = new Map<string, ResumePoint>();

export const trackResume = (
  scope: string,
  covers: Tracked["covers"],
  point: ResumePoint | null
) => {
  if (point === null) {
    tracked.delete(scope);
  } else {
    tracked.set(scope, { ...point, covers });
  }
};

export const takeResume = (scope: string) => {
  const point = restored.get(scope);
  restored.delete(scope);
  return point;
};

export const savedResumes = (
  queries: readonly Dehydrated[]
): readonly SavedResume[] =>
  [...tracked].map(([scope, { covers, since, through }]) => ({
    scope,
    since,
    through,
    hashes: queries
      .filter(
        ({ queryKey, state }) =>
          !state.isInvalidated &&
          state.dataUpdatedAt >= since &&
          covers(queryKey)
      )
      .map(({ queryHash }) => queryHash),
  }));

export const resumeRestored = (
  queryClient: QueryClient,
  saved: readonly SavedResume[]
): ReadonlySet<string> => {
  for (const { scope, since, through } of saved) {
    restored.set(scope, { since, through });
  }
  setTimeout(() => {
    const unclaimed = new Set(
      saved
        .filter(({ scope }) => restored.delete(scope))
        .flatMap(({ hashes }) => hashes)
    );
    if (unclaimed.size > 0) {
      queryClient
        .invalidateQueries({
          predicate: (query) => unclaimed.has(query.queryHash),
          refetchType: "none",
        })
        .catch(() => undefined);
    }
  }, CLAIM_MS);
  return new Set(saved.flatMap(({ hashes }) => hashes));
};

export const forgetResumes = () => {
  tracked.clear();
  restored.clear();
};
