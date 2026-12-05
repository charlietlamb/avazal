import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import type {
  GitHubConnection,
  GitHubRepo,
} from "@/ledger/api/contract/github";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopePicker } from "@/ledger/features/sources/scope-picker";
import { useGitHubRepoSave } from "@/ledger/features/sources/use-github-repo-save";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import { githubReposOptions } from "@/ledger/queries/github-queries";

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
}: {
  readonly connection: GitHubConnection;
  readonly manager: boolean;
}) {
  const { data } = useSuspenseQuery(
    githubReposOptions(connection.installationId)
  );
  const save = useGitHubRepoSave(connection.installationId);
  return (
    <ScopePicker
      action={
        manager ? (
          <a
            className={cn(BUTTON_BASE, BUTTON_VARIANT.ghost)}
            href={connection.manageUrl}
            rel="noreferrer"
            target="_blank"
          >
            Manage access on GitHub
            <Icon className="text-icon" glyph={externalGlyph} size={12} />
          </a>
        ) : null
      }
      disabled={!manager}
      items={data.items.map(itemOf)}
      label="Repositories"
      noun="repositories"
      onToggle={(item, selected) =>
        save.mutate({ repo: item.id, name: item.name, selected })
      }
    />
  );
}
