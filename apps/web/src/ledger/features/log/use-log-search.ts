import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";
import { type LogSearch, toLogFilters } from "@/ledger/features/log/log-search";

const route = getRouteApi(
  import.meta.env.VITE_DEMO_SITE === "true" ? "/" : "/_dashboard/log"
);

export function useLogSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = useCallback(
    (
      patch: Partial<LogSearch> | ((prev: LogSearch) => Partial<LogSearch>),
      replace = false
    ) =>
      navigate({
        search: (prev) => ({
          ...prev,
          ...(typeof patch === "function" ? patch(prev) : patch),
        }),
        replace,
      }),
    [navigate]
  );
  return { search, update };
}

export function useLogRequest() {
  return toLogFilters(route.useSearch());
}

export function useOpenEvent() {
  const navigate = route.useNavigate();
  return useCallback(
    (id: string | undefined) =>
      navigate({ search: (prev) => ({ ...prev, open: id }), replace: true }),
    [navigate]
  );
}
