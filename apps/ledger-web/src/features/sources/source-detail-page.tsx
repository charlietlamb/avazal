import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/components/panel/panel";
import { SourceDetailHeader } from "@/features/sources/source-detail-header";
import { SourceOverview } from "@/features/sources/source-overview";
import { SourceProperties } from "@/features/sources/source-properties";
import { sourceOptions } from "@/queries/source-queries";

const route = getRouteApi("/_app/sources/$sourceId");

export function SourceDetailPage() {
  const { sourceId } = route.useParams();
  const { data: source } = useSuspenseQuery(sourceOptions(sourceId));
  return (
    <Panel>
      <SourceDetailHeader name={source.name} />
      <div className="flex min-h-0 grow basis-0">
        <SourceOverview source={source} />
        <SourceProperties source={source} />
      </div>
    </Panel>
  );
}
