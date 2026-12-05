import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, Navigate } from "@tanstack/react-router";
import { isActiveLinear } from "@/ledger/api/contract/linear";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { LINEAR_STATUS } from "@/ledger/features/sources/connection-state";
import { EditScopeButton } from "@/ledger/features/sources/edit-scope-button";
import { LinearScopeDialog } from "@/ledger/features/sources/linear-scope-dialog";
import { linearStatusOptions } from "@/ledger/queries/linear-queries";

const route = getRouteApi("/_dashboard/sources/linear/$organizationId");

export function LinearConnectionPage() {
  const { organizationId } = route.useParams();
  const { data: linear } = useSuspenseQuery(linearStatusOptions());
  const connection = linear.connections.find(
    (candidate) => candidate.organizationId === organizationId
  );
  if (connection === undefined || !isActiveLinear(connection)) {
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
          {connection.name}
        </Panel.Title>
      </Panel.Header>
      <div className="flex min-h-0 grow basis-0">
        <div className="flex min-w-0 grow basis-0 flex-col overflow-y-auto px-14 pt-9">
          <div className="flex items-center gap-2">
            <SourceIcon className="text-icon" kind="linear" size={14} />
            <div className="font-medium text-ink-muted text-label/4.5">
              Linear
            </div>
          </div>
          <h2 className="mt-2.5 font-semibold text-heading/7.5 text-ink tracking-[-0.02em]">
            {connection.name}
          </h2>
          <EditScopeButton
            dialog={(open, onOpenChange) => (
              <LinearScopeDialog
                confirmLabel="Save"
                onOpenChange={onOpenChange}
                open={open}
                organizationId={organizationId}
              />
            )}
            label="Edit teams"
          />
        </div>
        <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
          <DetailRow className="h-8" label="Status" labelClassName="w-24">
            <div className="flex items-center gap-1.75">
              <StatusDot status={LINEAR_STATUS[connection.status].status} />
              <div className="text-ink text-label/4.5">
                {LINEAR_STATUS[connection.status].label}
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
