import { getRouteApi } from "@tanstack/react-router";
import type { SourcesSearch } from "@/ledger/features/sources/sources-search";

const route = getRouteApi("/_dashboard/sources/");

export function useSourcesSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = (patch: Partial<SourcesSearch>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace });
  return { search, update };
}
