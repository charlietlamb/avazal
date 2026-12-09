import type { Workspace } from "@avazal/schema/staff/metrics";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { dashboardPath } from "./dashboard-path";
import { MetricValue } from "./metric-value";

const metrics = [
  ["members", "Members"],
  ["active", "Active installs"],
  ["messages", "Captured messages"],
  ["externalEvents", "Milestones"],
  ["inboxCreated", "Inbox items created"],
] as const;

export function OrganizationTable({
  workspaces,
  page,
}: {
  readonly workspaces: readonly Workspace[];
  readonly page: string | null;
}) {
  if (workspaces.length === 0) {
    return (
      <EmptyState variant="table">
        <EmptyState.Title>No organizations</EmptyState.Title>
      </EmptyState>
    );
  }
  const columns: DataColumn<Workspace>[] = [
    {
      id: "id",
      header: <span className="px-3">Organization</span>,
      className: "w-40",
      cell: ({ id }) => (
        <a
          className={cn(
            "mx-2 rounded-sm px-1 py-0.5 font-mono text-ink text-label underline-offset-4 outline-none hover:underline",
            FOCUS_RING
          )}
          href={dashboardPath(page, id)}
        >
          {id}
        </a>
      ),
    },
    ...metrics.map(
      ([id, label]): DataColumn<Workspace> => ({
        id,
        align: "end",
        header: <span className="px-3">{label}</span>,
        cell: (org) => (
          <span className="px-3 text-ink-body text-label tabular-nums">
            <MetricValue value={org[id]} />
          </span>
        ),
      })
    ),
  ];
  return (
    <div className="overflow-x-auto">
      <DataTable
        columns={columns}
        frameClassName="min-w-185"
        label="Organizations"
        rowKey={({ id }) => id}
        rows={workspaces}
        variant="contained"
      />
    </div>
  );
}
