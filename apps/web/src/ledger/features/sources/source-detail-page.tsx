import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceDetailHeader } from "@/ledger/features/sources/source-detail-header";
import { SourceOverview } from "@/ledger/features/sources/source-overview";
import { SourceProperties } from "@/ledger/features/sources/source-properties";
import { sourceOptions } from "@/ledger/queries/source-queries";

const route = getRouteApi("/_dashboard/sources/$sourceId");

export function SourceDetailPage() {
  const { sourceId } = route.useParams();
  const { data: source } = useSuspenseQuery(sourceOptions(sourceId));
  return (
    <Panel>
      <SourceDetailHeader name={source.name} />
      <div className="flex min-h-0 grow basis-0 max-sm:flex-col max-sm:overflow-y-auto">
        <SourceOverview source={source} />
        <SourceProperties source={source} />
      </div>
    </Panel>
  );
}
