import {
  type DehydratedState,
  dehydrate,
  hydrate,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { decodeData, encodeData } from "@/data/device-cache/codec";
import { deviceKey } from "@/data/device-cache/device-key";
import { trackRestoredMessages } from "@/data/device-cache/restored-messages";
import {
  resumeRestored,
  type SavedResume,
  savedResumes,
} from "@/data/device-cache/resume-points";
import { openText, type Sealed, sealText } from "@/data/device-cache/seal";
import { readEntry, writeEntries } from "@/data/device-cache/store";
import { isLongLived, LONG_LIVED_MS } from "@/data/policy";
import { whenIdle } from "@/lib/when-idle";

const SAVE_EVERY_MS = 2000;
const DAY_MS = 24 * 60 * 60_000;
const MAX_AGE_MS = 7 * DAY_MS;
const RESUME_WITHIN_MS = 3 * DAY_MS;
const VERSION = String(import.meta.env.VITE_CACHE_VERSION ?? "dev");

type Dehydrated = DehydratedState["queries"][number];

export type Written = Map<string, number>;

interface Manifest {
  readonly hashes?: readonly string[];
  readonly resumes?: readonly SavedResume[];
  readonly savedAt: number;
  readonly version?: string;
}

const manifestKey = (userId: string) => `cache:${userId}`;
const entryKey = (userId: string, hash: string) => `cache:${userId}:${hash}`;

const firstPages = (query: Dehydrated): Dehydrated => {
  const pages = query.meta?.persistPages;
  const data = query.state.data as InfiniteData<unknown> | undefined;
  if (typeof pages !== "number" || !data?.pages) {
    return query;
  }
  return {
    ...query,
    state: {
      ...query.state,
      data: {
        pages: data.pages.slice(0, pages),
        pageParams: data.pageParams.slice(0, pages),
      },
    },
  };
};

export const persistable = (queryClient: QueryClient) =>
  dehydrate(queryClient, {
    shouldDehydrateQuery: (query) =>
      query.state.status === "success" &&
      query.state.data !== undefined &&
      isLongLived(query),
  }).queries.map(firstPages);

const isUnchanged = (written: Written) => (query: Dehydrated) =>
  written.get(query.queryHash) === query.state.dataUpdatedAt;

const sealChanged = (
  key: CryptoKey,
  userId: string,
  queries: readonly Dehydrated[]
) =>
  Promise.all(
    queries.flatMap((query) => {
      const text = encodeData(query);
      const at = entryKey(userId, query.queryHash);
      return text === null
        ? []
        : [sealText(key, text, at).then((sealed) => ({ query, at, sealed }))];
    })
  );

const save = async (
  queryClient: QueryClient,
  userId: string,
  written: Written,
  live: () => boolean
) => {
  const key = await deviceKey();
  if (key === null) {
    return;
  }
  const queries = persistable(queryClient);
  const resumes = savedResumes(queries);
  const unchanged = isUnchanged(written);
  const sealed = await sealChanged(
    key,
    userId,
    queries.filter((query) => !unchanged(query))
  );
  const next: Written = new Map(
    [...queries.filter(unchanged), ...sealed.map(({ query }) => query)].map(
      (query) => [query.queryHash, query.state.dataUpdatedAt]
    )
  );
  if (!live()) {
    return;
  }
  const manifest: Manifest = {
    version: VERSION,
    savedAt: Date.now(),
    hashes: [...next.keys()],
    resumes,
  };
  await writeEntries(
    [
      [manifestKey(userId), manifest],
      ...sealed.map(({ at, sealed }) => [at, sealed] as const),
    ],
    [...written.keys()]
      .filter((hash) => !next.has(hash))
      .map((hash) => entryKey(userId, hash))
  );
  written.clear();
  for (const [hash, at] of next) {
    written.set(hash, at);
  }
};

export const hydrateQueries = (
  queryClient: QueryClient,
  queries: readonly Dehydrated[],
  fresh: ReadonlySet<string> = new Set()
) => {
  const applied = queries.filter((query) => {
    const current = queryClient.getQueryCache().get(query.queryHash);
    return (
      current === undefined ||
      current.state.dataUpdatedAt < query.state.dataUpdatedAt
    );
  });
  hydrate(
    queryClient,
    { queries: [...queries], mutations: [] },
    { defaultOptions: { queries: { gcTime: LONG_LIVED_MS } } }
  );
  trackRestoredMessages(
    queryClient,
    applied.map((query) => query.queryHash)
  );
  const restored = new Set(queries.map((query) => query.queryHash));
  for (const query of queryClient.getQueryCache().getAll()) {
    if (
      restored.has(query.queryHash) &&
      query.state.fetchStatus === "fetching" &&
      query.state.data !== undefined
    ) {
      queryClient.setQueryData(query.queryKey, query.state.data, {
        updatedAt: query.state.dataUpdatedAt,
      });
    }
  }
  return queryClient.invalidateQueries({
    predicate: (query) =>
      restored.has(query.queryHash) && !fresh.has(query.queryHash),
    refetchType: "none",
  });
};

const openEntry = async (key: CryptoKey, userId: string, hash: string) => {
  const at = entryKey(userId, hash);
  const sealed = await readEntry<Sealed>(at);
  return sealed === undefined
    ? []
    : [decodeData(await openText(key, sealed, at)) as Dehydrated];
};

export const restoreDeviceCache = async (
  queryClient: QueryClient,
  userId: string
): Promise<Written> => {
  const [key, manifest] = await Promise.all([
    deviceKey(),
    readEntry<Manifest>(manifestKey(userId)),
  ]);
  const written: Written = new Map(
    (manifest?.hashes ?? []).map((hash) => [hash, Number.NaN])
  );
  if (
    key === null ||
    manifest?.version !== VERSION ||
    Date.now() - manifest.savedAt > MAX_AGE_MS
  ) {
    return written;
  }
  const queries = (
    await Promise.all(
      [...written.keys()].map((hash) =>
        openEntry(key, userId, hash).catch(() => [])
      )
    )
  ).flat();
  await hydrateQueries(
    queryClient,
    queries,
    Date.now() - manifest.savedAt < RESUME_WITHIN_MS
      ? resumeRestored(queryClient, manifest.resumes ?? [])
      : undefined
  );
  for (const query of queries) {
    written.set(query.queryHash, query.state.dataUpdatedAt);
  }
  return written;
};

export const keepDeviceCache = (
  queryClient: QueryClient,
  userId: string,
  written: Written = new Map()
) => {
  let live = true;
  let pending: ReturnType<typeof setTimeout> | null = null;
  let saving = Promise.resolve();
  const persist = () => {
    saving = saving
      .then(() =>
        live ? save(queryClient, userId, written, () => live) : undefined
      )
      .catch(() => undefined);
  };
  const flush = () => {
    pending = null;
    whenIdle(persist);
  };
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (
      pending === null &&
      (event.type === "removed" ||
        (event.type === "updated" && event.action.type === "success"))
    ) {
      pending = setTimeout(flush, SAVE_EVERY_MS);
    }
  });
  const onHide = () => {
    if (document.visibilityState === "hidden") {
      persist();
    }
  };
  document.addEventListener("visibilitychange", onHide);
  return () => {
    live = false;
    unsubscribe();
    document.removeEventListener("visibilitychange", onHide);
    if (pending !== null) {
      clearTimeout(pending);
    }
  };
};
