import { useSuspenseQuery } from "@tanstack/react-query";
import type {
  GitHubConnection,
  GitHubRepo,
} from "@/ledger/api/contract/github";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { GitHubManageLink } from "@/ledger/features/sources/github-manage-link";
import { GitHubScope } from "@/ledger/features/sources/github-scope";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import { ScopeFooter } from "@/ledger/features/sources/scope-footer";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { useScopeChoice } from "@/ledger/features/sources/use-scope-choice";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import {
  githubReposOptions,
  githubStatusOptions,
  saveGitHubReposMutation,
} from "@/ledger/queries/github-queries";

const itemOf = (repo: GitHubRepo): ScopeItem => ({
  id: repo.id,
  name: repo.name,
  selected: repo.selected,
  ...(repo.pushedAt === undefined
    ? {}
    : { meta: `Pushed ${relativeDayLabel(repo.pushedAt)}` }),
});

function GitHubChooser({
  installationId,
  manager,
  confirmLabel,
  onDone,
}: {
  readonly installationId: string;
  readonly manager: boolean;
  readonly confirmLabel: string;
  readonly onDone: () => void;
}) {
  const { data } = useSuspenseQuery(githubReposOptions(installationId));
  const items = data.items.map(itemOf);
  const { chosen, toggle } = useScopeChoice(items);
  const save = useScopeSave({
    mutation: saveGitHubReposMutation(installationId),
    refresh: [
      githubReposOptions(installationId).queryKey,
      githubStatusOptions().queryKey,
    ],
    unit: ["repository", "repositories"],
    onSaved: onDone,
  });
  return (
    <>
      <GitHubScope
        chosen={chosen}
        installationId={installationId}
        items={items}
        manager={manager}
        onToggle={toggle}
        scope={data.scope}
      />
      <ScopeFooter
        confirmLabel={confirmLabel}
        count={chosen.size}
        disabled={!manager || save.isPending}
        onConfirm={() => save.mutate([...chosen])}
        onLater={onDone}
        total={items.length}
      />
    </>
  );
}

export function GitHubScopeDialog({
  connection,
  manager,
  open,
  onOpenChange,
  confirmLabel,
}: {
  readonly connection: GitHubConnection;
  readonly manager: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly confirmLabel: string;
}) {
  return (
    <ScopeDialog
      meta={
        <>
          <SourceIcon className="text-icon" kind="github" size={14} />
          <div className="min-w-0 grow truncate font-medium text-ink-muted text-label/4.5">
            {connection.account}
          </div>
          {manager ? <GitHubManageLink href={connection.manageUrl} /> : null}
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      title="Record from GitHub"
    >
      <GitHubChooser
        confirmLabel={confirmLabel}
        installationId={connection.installationId}
        manager={manager}
        onDone={() => onOpenChange(false)}
      />
    </ScopeDialog>
  );
}
