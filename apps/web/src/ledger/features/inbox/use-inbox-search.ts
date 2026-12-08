import { getRouteApi, useRouter } from "@tanstack/react-router";

const route = getRouteApi("/_dashboard/inbox");

export function useInboxSearch() {
  const { open } = route.useSearch();
  const navigate = route.useNavigate();
  const router = useRouter();
  const { pathname } = router.state.location;
  const select = (ask: string | undefined) =>
    navigate({ search: (prev) => ({ ...prev, open: ask }), replace: true });
  const replaceSelection = (
    previous: string | undefined,
    next: string | undefined
  ) => {
    const current = router.latestLocation;
    if (current.pathname === pathname && current.search.open === previous) {
      select(next);
      return true;
    }
    return false;
  };
  return { open, select, replaceSelection };
}
