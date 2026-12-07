import { useQuery } from "@tanstack/react-query";
import { useDismissed } from "@/ledger/features/onboarding/use-relay";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function useFirstRun() {
  const dismissed = useDismissed();
  const sources = useQuery({ ...sourcesOptions(), enabled: !dismissed });
  const catalog = useQuery({ ...sourceCatalogOptions(), enabled: !dismissed });
  return (
    !dismissed &&
    sources.data?.items.length === 0 &&
    catalog.data !== undefined
  );
}
