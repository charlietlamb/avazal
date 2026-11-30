import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { PANEL_SURFACE } from "@/components/shell/app-sidebar-style";
import { TaskBoard } from "@/components/tasks/board/task-board";
import { NewItemDialog } from "@/components/tasks/new-item/new-item-dialog";
import { TaskPane } from "@/components/tasks/pane/task-pane";
import { TaskTable } from "@/components/tasks/table/task-table";
import { useMeasuredWidth } from "@/components/tasks/table/use-measured-width";
import { TaskDeleteConfirmation } from "@/components/tasks/task-delete-confirmation";
import { TasksContext } from "@/components/tasks/tasks-context";
import { TasksFailed } from "@/components/tasks/tasks-failed";
import { TasksToolbar } from "@/components/tasks/tasks-toolbar";
import { TasksUnavailable } from "@/components/tasks/tasks-unavailable";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";
import { useTodoArrows } from "@/components/tasks/use-todo-arrows";
import { ApiError } from "@/lib/network/api";

const PAGE_INSET = 48;
const NOT_FOUND = 404;

const isNoAccess = (error: unknown) =>
  error instanceof ApiError && error.status === NOT_FOUND;

const tabLabel = (conversation: Conversation, fileId: ExternalId) =>
  conversation.tabs.find((tab) => tab.fileId === fileId)?.label ?? "this list";

export function TasksTab({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const { measure, width } = useMeasuredWidth();
  const tab = useTasksTab(conversation, fileId, width - PAGE_INSET);
  const { context } = tab;
  const sheet = useRef<HTMLDivElement>(null);
  useTodoArrows(context, sheet);
  if (!tab.enabled || isNoAccess(tab.error)) {
    return <TasksUnavailable to={conversation.id} />;
  }
  return (
    <TasksContext value={context}>
      <WithMembers members={context.source.members}>
        <div
          className="flex min-h-0 min-w-0 flex-1 overflow-clip"
          data-design="todo-sheet"
          ref={sheet}
        >
          <SidePane.Layout
            pane={
              tab.pane === null ? null : (
                <div
                  className="flex h-full min-h-0 bg-background p-2"
                  data-design="todo-pane-plane"
                >
                  <div
                    className={cn(
                      PANEL_SURFACE,
                      "[--pane-edge:var(--color-border)]"
                    )}
                  >
                    <TaskPane {...tab.pane} />
                  </div>
                </div>
              )
            }
          >
            <TableToolbar {...tab.toolbar}>
              <div
                className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-1.5 pb-6"
                data-design="todo-body"
                ref={measure}
              >
                <TasksToolbar
                  counts={tab.error === null ? tab.counts : null}
                  dropped={tab.layout === "table" ? tab.fit.dropped : []}
                  loading={tab.loading || tab.error !== null}
                  onTab={tab.setTab}
                  properties={[
                    ...tab.fit.lanes.map((lane) => lane.field),
                    ...tab.fit.dropped,
                    ...tab.applied.hiddenFields,
                  ]}
                  tabs={tab.tabs}
                />
                {tab.error === null ? null : (
                  <TasksFailed
                    error={tab.error}
                    label={tabLabel(conversation, fileId)}
                    onRetry={tab.retry}
                  />
                )}
                {tab.error === null && tab.layout === "board" ? (
                  <TaskBoard
                    field={tab.board.field}
                    fields={tab.applied.fields}
                    lanes={tab.board.lanes}
                    loading={tab.loading}
                  />
                ) : null}
                {tab.error === null && tab.layout !== "board" ? (
                  <TaskTable
                    applied={tab.applied}
                    content={tab.content}
                    fit={tab.fit}
                    lanes={tab.lanes}
                    layout={tab.layout}
                    loading={tab.loading}
                    onClearFilters={tab.clearAll}
                  />
                ) : null}
              </div>
            </TableToolbar>
          </SidePane.Layout>
        </div>
        <TaskDeleteConfirmation deletion={tab.deletion} />
        <DialogPresence value={context.adding}>
          {(values) => (
            <NewItemDialog
              list={{
                conversation,
                fileId,
                label: tabLabel(conversation, fileId),
              }}
              onClose={() => context.setAdding(null)}
              prefill={
                Object.keys(values).length === 0 ? undefined : { values }
              }
            />
          )}
        </DialogPresence>
      </WithMembers>
    </TasksContext>
  );
}
