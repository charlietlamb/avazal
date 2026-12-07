import { useSuspenseQuery } from "@tanstack/react-query";
import {
  type GithubAppSource,
  isGithubApp,
} from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { GitHubManageLink } from "@/ledger/features/sources/github-manage-link";
import { GitHubScope } from "@/ledger/features/sources/github-scope";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import { ScopeFooter } from "@/ledger/features/sources/scope-footer";
import { targetItem } from "@/ledger/features/sources/target-item";
import { useManager } from "@/ledger/features/sources/use-manager";
import { useScopeChoice } from "@/ledger/features/sources/use-scope-choice";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { isGithubUrl } from "@/ledger/lib/safe-url";
import { sourceOptions } from "@/ledger/queries/source-queries";
import { targetsOptions } from "@/ledger/queries/target-queries";

const UNIT = ["repository", "repositories"] as const;

function GitHubChooser({
  confirmLabel,
  onDone,
  source,
}: {
  readonly confirmLabel: string;
  readonly onDone: () => void;
  readonly source: GithubAppSource;
}) {
  const manager = useManager();
  const { data: fresh } = useSuspenseQuery(sourceOptions(source.id));
  const { data } = useSuspenseQuery(targetsOptions(source.id));
  const items = data.map((target) => targetItem("github", target));
  const { chosen, toggle } = useScopeChoice(items);
  const save = useScopeSave({
    sourceId: source.id,
    unit: UNIT,
    onSaved: onDone,
  });
  const { scope } = (isGithubApp(fresh) ? fresh : source).github;
  return (
    <>
      <GitHubScope
        chosen={chosen}
        items={items}
        manager={manager}
        onToggle={toggle}
        scope={scope}
        sourceId={source.id}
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
  confirmLabel,
  onOpenChange,
  open,
  source,
}: {
  readonly confirmLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly source: GithubAppSource;
}) {
  const manager = useManager();
  return (
    <ScopeDialog
      meta={
        <>
          <SourceIcon className="text-icon" kind="github" size={14} />
          <div className="min-w-0 grow truncate font-medium text-ink-muted text-label/4.5">
            {source.github.account}
          </div>
          {manager && isGithubUrl(source.github.manageUrl) ? (
            <GitHubManageLink href={source.github.manageUrl} />
          ) : null}
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      title="Record from GitHub"
    >
      <GitHubChooser
        confirmLabel={confirmLabel}
        onDone={() => onOpenChange(false)}
        source={source}
      />
    </ScopeDialog>
  );
}
