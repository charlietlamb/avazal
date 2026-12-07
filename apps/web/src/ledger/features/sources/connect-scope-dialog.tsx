import { useQuery } from "@tanstack/react-query";
import { LinearScopeDialog } from "@/ledger/features/sources/linear-scope-dialog";
import { SlackScopeDialog } from "@/ledger/features/sources/slack-scope-dialog";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { linearStatusOptions } from "@/ledger/queries/linear-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export function ConnectScopeDialog() {
  const { search, update } = useSourcesSearch();
  const sources = useQuery({
    ...sourcesOptions(),
    enabled: search.source !== undefined,
  });
  const linear = useQuery({
    ...linearStatusOptions(),
    enabled: search.organization !== undefined,
  });
  const source = sources.data?.items.find(({ id }) => id === search.source);
  const organization = linear.data?.connections.find(
    ({ organizationId }) => organizationId === search.organization
  );
  if (source !== undefined) {
    return (
      <SlackScopeDialog
        confirmLabel="Start recording"
        onOpenChange={(open) => open || update({ source: undefined }, true)}
        open
        sourceId={source.id}
      />
    );
  }
  if (organization !== undefined) {
    return (
      <LinearScopeDialog
        confirmLabel="Start recording"
        onOpenChange={(open) =>
          open || update({ organization: undefined }, true)
        }
        open
        organizationId={organization.organizationId}
      />
    );
  }
  return null;
}
