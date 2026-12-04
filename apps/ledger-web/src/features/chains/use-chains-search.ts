import { getRouteApi } from "@tanstack/react-router";
import type { ChainsSearch } from "@/features/chains/chains-search";

const route = getRouteApi("/_app/chains/");

export function useChainsSearch() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const update = (patch: Partial<ChainsSearch>, replace = false) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace });
  return { search, update };
}
