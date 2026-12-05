import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type {
  GitHubConnection,
  GitHubRepo,
} from "@/ledger/api/contract/github";
import { GitHubActivity } from "@/ledger/features/sources/github-activity";
import {
  enabledFamilies,
  FAMILIES,
} from "@/ledger/features/sources/github-families";
import { GitHubRecordNew } from "@/ledger/features/sources/github-record-new";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopePicker } from "@/ledger/features/sources/scope-picker";
import { useGitHubRepoSave } from "@/ledger/features/sources/use-github-repo-save";
import { useGitHubScopeSave } from "@/ledger/features/sources/use-github-scope-save";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import { githubReposOptions } from "@/ledger/queries/github-queries";

type ScopeTab = "repositories" | "activity";

const itemOf = (repo: GitHubRepo): ScopeItem => ({
  id: repo.id,
  name: repo.name,
  selected: repo.selected,
  ...(repo.pushedAt === undefined
    ? {}
    : { meta: `Pushed ${relativeDayLabel(repo.pushedAt)}` }),
});

export function GitHubScope({
  connection,
  manager,
  action,
}: {
  readonly connection: GitHubConnection;
  readonly manager: boolean;
  readonly action?: ReactNode;
}) {
  const [tab, setTab] = useState<ScopeTab>("repositories");
  const { data } = useSuspenseQuery(
    githubReposOptions(connection.installationId)
  );
  const repoSave = useGitHubRepoSave(connection.installationId);
  const scopeSave = useGitHubScopeSave(connection.installationId);
  const picked = data.items.filter((repo) => repo.selected).length;
  return (
    <div className="flex min-h-0 flex-col">
      <Tabs className="w-full shrink-0" size="md" variant="segmented">
        <Tabs.Tab
          active={tab === "repositories"}
          className="flex-1 justify-center"
          onClick={() => setTab("repositories")}
        >
          Repositories
          <Tabs.Count>{picked}</Tabs.Count>
        </Tabs.Tab>
        <Tabs.Tab
          active={tab === "activity"}
          className="flex-1 justify-center"
          onClick={() => setTab("activity")}
        >
          Activity
          <Tabs.Count>
            {enabledFamilies(data.scope)} of {FAMILIES.length}
          </Tabs.Count>
        </Tabs.Tab>
      </Tabs>
      {tab === "repositories" ? (
        <>
          <div className="mt-3">
            <GitHubRecordNew
              checked={data.scope.recordNew}
              disabled={!manager}
              onCheckedChange={(recordNew) =>
                scopeSave.mutate({ ...data.scope, recordNew })
              }
            />
          </div>
          <ScopePicker
            action={action}
            className="mt-1"
            disabled={!manager}
            items={data.items.map(itemOf)}
            label="Repositories"
            noun="repositories"
            onToggle={(item, selected) =>
              repoSave.mutate({ repo: item.id, name: item.name, selected })
            }
          />
        </>
      ) : (
        <div className="mt-3">
          <GitHubActivity
            disabled={!manager}
            onChange={(scope) => scopeSave.mutate(scope)}
            scope={data.scope}
          />
        </div>
      )}
    </div>
  );
}
