import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";
import type { LogSearch } from "@/features/log/log-search";

const route = getRouteApi("/_app/log");

export function useLogSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = useCallback(
    (patch: Partial<LogSearch>, replace = false) =>
      navigate({ search: (prev) => ({ ...prev, ...patch }), replace }),
    [navigate]
  );
  return { search, update };
}

export function useToggleOpenEvent() {
  const navigate = route.useNavigate();
  return useCallback(
    (id: string) =>
      navigate({
        search: (prev) => ({
          ...prev,
          open: prev.open === id ? undefined : id,
        }),
        replace: true,
      }),
    [navigate]
  );
}
