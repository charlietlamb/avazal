import { showsSampleData } from "@/ledger/api/ledger";
import { type LogSearch, toLogFilters } from "@/ledger/features/log/log-search";
import { logEventsOptions, refreshLogHead } from "@/ledger/queries/log-queries";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import type { SessionResult } from "@/lib/auth/session-state";
import { queryClient } from "@/query-client";

export const loadLog = (
  cause: "preload" | "enter" | "stay",
  session: SessionResult["session"],
  search: LogSearch
) => {
  if (typeof window === "undefined" || session !== "signedIn") {
    return;
  }
  queryClient.prefetchQuery(sessionOptions());
  if (showsSampleData) {
    queryClient.prefetchQuery(sourcesOptions());
    queryClient.prefetchQuery(peopleOptions());
  }
  const filters = toLogFilters(search);
  const events = logEventsOptions(filters);
  if (cause === "stay") {
    return queryClient.ensureInfiniteQueryData(events);
  }
  if (cause === "enter") {
    refreshLogHead(queryClient, filters);
  }
  queryClient.prefetchInfiniteQuery(events);
};
