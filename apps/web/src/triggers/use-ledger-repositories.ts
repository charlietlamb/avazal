import { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Schema } from "effect";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import { targetsOptions } from "@/ledger/queries/target-queries";
import type { WhenOption } from "@/triggers/use-when-options";

const isRepositoryId = Schema.is(GithubRepositoryId);

export function useLedgerRepositories(): readonly WhenOption<GithubRepositoryId>[] {
  const github =
    useQuery(sourcesOptions()).data?.items.filter(
      ({ kind }) => kind === "github"
    ) ?? [];
  return useQueries({
    queries: github.map(({ id }) => targetsOptions(id)),
    combine: (results) =>
      results.flatMap(({ data = [] }) =>
        data.flatMap(({ id, name, recorded }) =>
          recorded && isRepositoryId(id) ? [{ id, label: name }] : []
        )
      ),
  });
}
