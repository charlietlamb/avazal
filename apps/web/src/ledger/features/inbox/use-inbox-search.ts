import { getRouteApi } from "@tanstack/react-router";

const route = getRouteApi("/_dashboard/inbox");

export function useInboxSearch() {
  const { open } = route.useSearch();
  const navigate = route.useNavigate();
  const select = (ask: string) =>
    navigate({ search: (prev) => ({ ...prev, open: ask }), replace: true });
  return { open, select };
}
