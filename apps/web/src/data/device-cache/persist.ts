import {
  type DehydratedState,
  dehydrate,
  hydrate,
  type QueryClient,
} from "@tanstack/react-query";
import { decodeData, encodeData } from "@/data/device-cache/codec";
import { deviceKey } from "@/data/device-cache/device-key";
import { openText, type Sealed, sealText } from "@/data/device-cache/seal";
import { readEntry, writeEntry } from "@/data/device-cache/store";
import { isLongLived } from "@/data/policy";
import { whenIdle } from "@/lib/when-idle";

const SAVE_EVERY_MS = 2000;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const BUILD = String(import.meta.env.VITE_BUILD_ID ?? "dev");

interface Snapshot {
  readonly build: string;
  readonly savedAt: number;
  readonly sealed: Sealed;
}

const entryFor = (userId: string) => `cache:${userId}`;

export const snapshotText = (queryClient: QueryClient) => {
  const { queries } = dehydrate(queryClient, {
    shouldDehydrateQuery: (query) =>
      query.state.status === "success" &&
      query.state.data !== undefined &&
      isLongLived(query),
  });
  const parts = queries.flatMap((query) => {
    const text = encodeData(query);
    return text === null ? [] : [text];
  });
  return `[${parts.join(",")}]`;
};

const save = async (
  queryClient: QueryClient,
  userId: string,
  live: () => boolean
) => {
  const key = await deviceKey();
  if (key === null) {
    return;
  }
  const snapshot: Snapshot = {
    build: BUILD,
    savedAt: Date.now(),
    sealed: await sealText(key, snapshotText(queryClient)),
  };
  if (live()) {
    await writeEntry(entryFor(userId), snapshot);
  }
};

export const hydrateText = (queryClient: QueryClient, text: string) => {
  const queries = decodeData(text) as DehydratedState["queries"];
  hydrate(queryClient, { queries, mutations: [] });
  const restored = new Set(queries.map((query) => query.queryHash));
  /* A fetch already in flight reverts to its pre-restore state when its last
     observer leaves; a manual write makes the restored data its revert point. */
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
    predicate: (query) => restored.has(query.queryHash),
    refetchType: "none",
  });
};

export const restoreDeviceCache = async (
  queryClient: QueryClient,
  userId: string
) => {
  const [key, snapshot] = await Promise.all([
    deviceKey(),
    readEntry<Snapshot>(entryFor(userId)),
  ]);
  if (
    key === null ||
    snapshot === undefined ||
    snapshot.build !== BUILD ||
    Date.now() - snapshot.savedAt > MAX_AGE_MS
  ) {
    return;
  }
  await hydrateText(queryClient, await openText(key, snapshot.sealed));
};

export const keepDeviceCache = (queryClient: QueryClient, userId: string) => {
  let live = true;
  let pending: ReturnType<typeof setTimeout> | null = null;
  const persist = () => {
    if (live) {
      save(queryClient, userId, () => live).catch(() => undefined);
    }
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
