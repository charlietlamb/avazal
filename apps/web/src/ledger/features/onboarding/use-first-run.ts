import { useQuery } from "@tanstack/react-query";
import { useDismissed } from "@/ledger/features/onboarding/use-relay";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { linearStatusOptions } from "@/ledger/queries/linear-queries";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function useFirstRun() {
  const dismissed = useDismissed();
  const sources = useQuery({ ...sourcesOptions(), enabled: !dismissed });
  const github = useQuery({ ...githubStatusOptions(), enabled: !dismissed });
  const linear = useQuery({ ...linearStatusOptions(), enabled: !dismissed });
  const catalog = useQuery({ ...sourceCatalogOptions(), enabled: !dismissed });
  return (
    !dismissed &&
    sources.data?.items.length === 0 &&
    catalog.data !== undefined &&
    !github.isPending &&
    !linear.isPending &&
    (github.data?.connections.length ?? 0) === 0 &&
    (linear.data?.connections.length ?? 0) === 0
  );
}
