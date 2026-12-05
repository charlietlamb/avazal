import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, Navigate } from "@tanstack/react-router";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { GITHUB_STATUS } from "@/ledger/features/sources/connection-state";
import { EditScopeButton } from "@/ledger/features/sources/edit-scope-button";
import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

const route = getRouteApi("/_dashboard/sources/github/$installationId");

export function GitHubConnectionPage() {
  const { installationId } = route.useParams();
  const { github: setup } = route.useSearch();
  const navigate = route.useNavigate();
  const { data: session } = useSuspenseQuery(sessionOptions());
  const { data: github } = useSuspenseQuery(githubStatusOptions());
  const connection = github.connections.find(
    (candidate) => candidate.installationId === installationId
  );
  if (connection === undefined) {
    return <Navigate to="/sources" />;
  }
  const manager = session.role !== "member";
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
          <h2 className="wrap-anywhere mt-2.5 min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
            {connection.account}
          </h2>
          {manager ? (
            <EditScopeButton
              dialog={(open, onOpenChange) => (
                <GitHubScopeDialog
                  confirmLabel="Save"
                  connection={connection}
                  manager={manager}
                  onOpenChange={onOpenChange}
                  open={open}
                />
              )}
              label="Edit repositories"
            />
          ) : null}
          <GitHubScopeDialog
            confirmLabel="Start recording"
            connection={connection}
            manager={manager}
            onOpenChange={(open) =>
              open || navigate({ search: { github: undefined }, replace: true })
            }
            open={setup === "connected"}
          />
        </div>
        <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
          <DetailRow className="h-8" label="Status" labelClassName="w-24">
            <div className="flex items-center gap-1.75">
              <StatusDot status={GITHUB_STATUS[connection.status].status} />
              <div className="text-ink text-label/4.5">
                {GITHUB_STATUS[connection.status].label}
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
