import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  isConnection,
  isGithubApp,
  type Source,
} from "@/ledger/api/contract/source";
import {
  CONNECTION_STATE,
  isActive,
} from "@/ledger/features/sources/connection-state";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import { SourceConnectionActions } from "@/ledger/features/sources/source-connection-actions";
import type { SourceItem } from "@/ledger/features/sources/source-item";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { senderLabel, senderOf } from "@/ledger/features/sources/source-sender";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const detailOf = (source: Source) => {
  if (source.kind === "webhook") {
    return senderLabel(source);
  }
  if (source.kind === "gmail") {
    return source.gmail.email;
  }
  if (isGithubApp(source)) {
    return `GitHub · ${plural(source.github.repositories, "repository", "repositories")}`;
  }
  if (source.kind === "github") {
    return source.name === "GitHub webhook"
      ? undefined
      : "Manual GitHub webhook";
  }
  return source.kind === "slack" || source.kind === "linear"
    ? SOURCE_KIND_LABEL[source.kind]
    : undefined;
};

const linkable = (source: Source) =>
  !isConnection(source) || source.kind === "slack" || isActive(source.status);

const sourceItem = (source: Source): SourceItem => ({
  actions: <SourceConnectionActions source={source} />,
  detail: detailOf(source),
  id: source.id,
  kind: source.kind,
  lastEvent: source.lastEvent,
  link: linkable(source)
    ? { to: "/sources/$sourceId", params: { sourceId: source.id } }
    : undefined,
  logo: senderOf(source)?.logo,
  name: source.name,
  status: CONNECTION_STATE[source.status].status,
  statusLabel: CONNECTION_STATE[source.status].label,
});

export function useSourceItems() {
  const { data } = useSuspenseQuery(sourcesOptions());
  const { search } = useSourcesSearch();
  return filterSources(data.items.map(sourceItem), search);
}
