import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, Navigate } from "@tanstack/react-router";
import type { GitHubConnection } from "@/ledger/api/contract/github";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { EditScopeButton } from "@/ledger/features/sources/edit-scope-button";
import { GITHUB_STATUS } from "@/ledger/features/sources/github-connection-state";
import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { githubStatusOptions } from "@/ledger/queries/github-queries";

const route = getRouteApi("/_dashboard/sources/github/$installationId");

const DOT: Readonly<Record<GitHubConnection["status"], SourceStatus>> = {
  live: "live",
  waiting: "waiting",
  paused: "waiting",
  error: "disconnected",
  revoked: "disconnected",
  disconnected: "disconnected",
};

export function GitHubConnectionPage() {
  const { installationId } = route.useParams();
  const { data: github } = useSuspenseQuery(githubStatusOptions());
  const connection = github.connections.find(
    (candidate) => candidate.installationId === installationId
  );
  if (connection === undefined) {
    return <Navigate to="/sources" />;
  }
  return (
    <Panel>
      <Panel.Header>
        <Link className="text-ink-muted text-sm/5 outline-none" to="/sources">
          Sources
        </Link>
        <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
        <Panel.Title className="min-w-0 truncate">
          {connection.account}
        </Panel.Title>
      </Panel.Header>
      <div className="flex min-h-0 grow basis-0">
        <div className="flex min-w-0 grow basis-0 flex-col overflow-y-auto px-14 pt-9">
          <div className="flex items-center gap-2">
            <SourceIcon className="text-icon" kind="github" size={14} />
            <div className="font-medium text-ink-muted text-label/4.5">
              GitHub
            </div>
          </div>
          <h2 className="mt-2.5 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
            {connection.account}
          </h2>
          <EditScopeButton
            dialog={(open, onOpenChange) => (
              <GitHubScopeDialog
                confirmLabel="Save"
                installationId={connection.installationId}
                onOpenChange={onOpenChange}
                open={open}
              />
            )}
            label="Edit repositories"
          />
        </div>
        <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
          <DetailRow className="h-8" label="Status" labelClassName="w-24">
            <div className="flex items-center gap-1.75">
              <StatusDot status={DOT[connection.status]} />
              <div className="text-ink text-label/4.5">
                {GITHUB_STATUS[connection.status]}
              </div>
            </div>
          </DetailRow>
          <DetailRow className="h-8" label="Visibility" labelClassName="w-24">
            <div className="text-ink text-label/4.5">Workspace</div>
          </DetailRow>
        </aside>
      </div>
    </Panel>
  );
}
