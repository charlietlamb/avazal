import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  type GitHubConnection,
  isActiveInstallation,
} from "@/ledger/api/contract/github";
import {
  isActiveLinear,
  type LinearConnection,
} from "@/ledger/api/contract/linear";
import type { Source } from "@/ledger/api/contract/source";
import {
  GITHUB_STATUS,
  LINEAR_STATUS,
} from "@/ledger/features/sources/connection-state";
import { filterSources } from "@/ledger/features/sources/filter-sources";
import { GitHubInstallationActions } from "@/ledger/features/sources/github-installation-actions";
import { LinearConnectionMenu } from "@/ledger/features/sources/linear-connection-menu";
import { SourceConnectionActions } from "@/ledger/features/sources/source-connection-actions";
import type { SourceItem } from "@/ledger/features/sources/source-item";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";
import { useLinearSetup } from "@/ledger/features/sources/use-linear-setup";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const githubItem = (connection: GitHubConnection): SourceItem => ({
  actions: <GitHubInstallationActions connection={connection} />,
  detail: `GitHub · ${plural(connection.repositories, "repository", "repositories")}`,
  id: `github:${connection.installationId}`,
  kind: "github",
  lastEvent: connection.lastEvent,
  link: isActiveInstallation(connection)
    ? {
        to: "/sources/github/$installationId",
        params: { installationId: connection.installationId },
      }
    : undefined,
  name: connection.account,
  status: GITHUB_STATUS[connection.status].status,
  statusLabel: GITHUB_STATUS[connection.status].label,
});

const linearItem = (connection: LinearConnection): SourceItem => ({
  actions: <LinearConnectionMenu connection={connection} />,
  detail: "Linear",
  id: `linear:${connection.organizationId}`,
  kind: "linear",
  lastEvent: connection.lastEvent,
  link: isActiveLinear(connection)
    ? {
        to: "/sources/linear/$organizationId",
        params: { organizationId: connection.organizationId },
      }
    : undefined,
  name: connection.name,
  status: LINEAR_STATUS[connection.status].status,
  statusLabel: LINEAR_STATUS[connection.status].label,
});

const detailOf = (source: Source) => {
  if (source.kind === "github") {
    return source.name === "GitHub webhook"
      ? undefined
      : "Manual GitHub webhook";
  }
  return source.kind === "slack" ? SOURCE_KIND_LABEL.slack : undefined;
};

const sourceItem = (source: Source): SourceItem => ({
  actions: <SourceConnectionActions source={source} />,
  detail: detailOf(source),
  id: source.id,
  kind: source.kind,
  lastEvent: source.lastEvent,
  link: { to: "/sources/$sourceId", params: { sourceId: source.id } },
  name: source.name,
  status: source.status,
});

export function useSourceItems() {
  const { data } = useSuspenseQuery(sourcesOptions());
  const github = useGitHubSetup();
  const linear = useLinearSetup();
  const { search } = useSourcesSearch();
  return filterSources(
    [
      ...github.connections.map(githubItem),
      ...linear.connections.map(linearItem),
      ...data.items.map(sourceItem),
    ],
    search
  );
}
