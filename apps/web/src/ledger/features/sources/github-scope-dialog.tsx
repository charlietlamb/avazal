import { useSuspenseQuery } from "@tanstack/react-query";
import type { GitHubRepo } from "@/ledger/api/contract/github";
import { externalGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import {
  githubReposOptions,
  githubStatusOptions,
  saveGitHubReposMutation,
} from "@/ledger/queries/github-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

const RECENT = new Set(["Today", "Yesterday"]);

const pushedLabel = (iso: string) => {
  const label = relativeDayLabel(iso);
  return RECENT.has(label) ? label.toLowerCase() : label;
};

const itemOf = (repo: GitHubRepo): ScopeItem => ({
  id: repo.id,
  name: repo.name,
  selected: repo.selected,
  ...(repo.pushedAt === undefined
    ? {}
    : { meta: `Pushed ${pushedLabel(repo.pushedAt)}` }),
});

function GitHubMeta({ installationId }: { readonly installationId: string }) {
  const { data } = useSuspenseQuery(githubStatusOptions());
  const connection = data.connections.find(
    (candidate) => candidate.installationId === installationId
  );
  return connection === undefined ? null : (
    <>
      <SourceIcon className="text-icon" kind="github" size={14} />
      <div className="min-w-0 grow truncate font-medium text-ink-muted text-label/4.5">
        {connection.account}
      </div>
      <a
        className="flex shrink-0 items-center gap-1.25 rounded-xs font-medium text-ink-muted text-xs/4 outline-none hover:text-ink focus-visible:text-ink"
        href={connection.manageUrl}
        rel="noreferrer"
        target="_blank"
      >
        Manage access on GitHub
        <Icon className="text-icon" glyph={externalGlyph} size={11} />
      </a>
    </>
  );
}

function GitHubChooser({
  installationId,
  confirmLabel,
  onSaved,
}: {
  readonly installationId: string;
  readonly confirmLabel: string;
  readonly onSaved: () => void;
}) {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const { data } = useSuspenseQuery(githubReposOptions(installationId));
  const save = useScopeSave({
    mutation: saveGitHubReposMutation(installationId),
    refresh: [githubStatusOptions().queryKey],
    unit: ["repository", "repositories"],
    onSaved,
  });
  return (
    <ScopeChooser
      confirmLabel={confirmLabel}
      disabled={session.role === "member"}
      items={data.items.map(itemOf)}
      noun="repositories"
      onLater={onSaved}
      onSave={(ids) => save.mutate(ids)}
      pending={save.isPending}
    />
  );
}

export function GitHubScopeDialog({
  installationId,
  open,
  onOpenChange,
  confirmLabel,
}: {
  readonly installationId: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly confirmLabel: string;
}) {
  return (
    <ScopeDialog
      meta={<GitHubMeta installationId={installationId} />}
      onOpenChange={onOpenChange}
      open={open}
      title="Choose repositories"
    >
      <GitHubChooser
        confirmLabel={confirmLabel}
        installationId={installationId}
        onSaved={() => onOpenChange(false)}
      />
    </ScopeDialog>
  );
}
