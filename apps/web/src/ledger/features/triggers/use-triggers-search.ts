import { getRouteApi } from "@tanstack/react-router";
import type { TriggersSearch } from "@/ledger/features/triggers/triggers-search";

const route = getRouteApi("/_dashboard/triggers/");

export function useTriggersSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = (patch: Partial<TriggersSearch>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace });
  const clear = () =>
    navigate({ search: { q: search.q, status: undefined, source: undefined } });
  return { search, update, clear };
}
