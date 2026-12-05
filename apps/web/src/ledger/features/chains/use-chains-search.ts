import { getRouteApi } from "@tanstack/react-router";
import type { ChainsSearch } from "@/ledger/features/chains/chains-search";

const route = getRouteApi("/_dashboard/chains/");

export function useChainsSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = (patch: Partial<ChainsSearch>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace });
  return { search, update };
}
