import type { GithubScope } from "@avazal/ledger/schema/github-scope";
import { Tabs } from "@avazal/ui/components/tabs/tabs";
import { useState } from "react";
import { GitHubActivity } from "@/ledger/features/sources/github-activity";
import {
  enabledFamilies,
  FAMILIES,
} from "@/ledger/features/sources/github-families";
import { GitHubRecordNew } from "@/ledger/features/sources/github-record-new";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeList } from "@/ledger/features/sources/scope-list";
import { useGitHubScopeSave } from "@/ledger/features/sources/use-github-scope-save";

type ScopeTab = "repositories" | "activity";

export function GitHubScope({
  installationId,
  scope,
  items,
  chosen,
  manager,
  onToggle,
}: {
  readonly installationId: string;
  readonly scope: GithubScope;
  readonly items: readonly ScopeItem[];
  readonly chosen: ReadonlySet<string>;
  readonly manager: boolean;
  readonly onToggle: (ids: readonly string[], selected: boolean) => void;
}) {
  const [tab, setTab] = useState<ScopeTab>("repositories");
  const scopeSave = useGitHubScopeSave(installationId);
  return (
    <>
      <Tabs className="w-full shrink-0" size="md" variant="segmented">
        <Tabs.Tab
          active={tab === "repositories"}
          className="flex-1 justify-center"
          onClick={() => setTab("repositories")}
        >
          Repositories
          <Tabs.Count>{chosen.size}</Tabs.Count>
        </Tabs.Tab>
        <Tabs.Tab
          active={tab === "activity"}
          className="flex-1 justify-center"
          onClick={() => setTab("activity")}
        >
          Activity
          <Tabs.Count>
            {enabledFamilies(scope)} of {FAMILIES.length}
          </Tabs.Count>
        </Tabs.Tab>
      </Tabs>
      {tab === "repositories" ? (
        <>
          <GitHubRecordNew
            checked={scope.recordNew}
            disabled={!manager}
            onCheckedChange={(recordNew) =>
              scopeSave.mutate({ ...scope, recordNew })
            }
          />
          <ScopeList
            chosen={chosen}
            disabled={!manager}
            items={items}
            noun="repositories"
            onToggle={onToggle}
          />
        </>
      ) : (
        <div className="flex h-73 shrink-0 flex-col overflow-y-auto">
          <GitHubActivity
            disabled={!manager}
            onChange={(next) => scopeSave.mutate(next)}
            scope={scope}
          />
        </div>
      )}
    </>
  );
}
