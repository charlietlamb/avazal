import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { SidePane } from "@avazal/ui/components/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { FunnelSimpleIcon, ListChecksIcon } from "@phosphor-icons/react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { FilterBar } from "@/components/tasks/filter-bar";
import { TaskPane } from "@/components/tasks/task-pane";
import { TaskTable } from "@/components/tasks/task-table";
import { TasksContext } from "@/components/tasks/tasks-context";
import { TasksEmpty } from "@/components/tasks/tasks-empty";
import { TasksFailed } from "@/components/tasks/tasks-failed";
import { TasksToolbar } from "@/components/tasks/tasks-toolbar";
import { TasksUnavailable } from "@/components/tasks/tasks-unavailable";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";

const tabLabel = (conversation: Conversation, fileId: ExternalId) =>
  conversation.tabs.find((tab) => tab.fileId === fileId)?.label ?? "this list";

export function TasksTab({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const tab = useTasksTab(conversation, fileId);
  const { context } = tab;
  if (!tab.enabled) {
    return <TasksUnavailable to={conversation.id} />;
  }
  if (tab.error !== null) {
    return (
      <TasksFailed
        error={tab.error}
        label={tabLabel(conversation, fileId)}
        onRetry={tab.retry}
      />
    );
  }
  return (
    <TasksContext value={context}>
      <WithMembers members={context.source.members}>
        <SidePane.Layout
          pane={tab.pane === null ? null : <TaskPane {...tab.pane} />}
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pb-12 [scrollbar-gutter:stable]">
            <SkeletonScope loading={tab.loading}>
              <TasksToolbar
                applied={tab.applied}
                onSearch={tab.setSearch}
                search={tab.search}
              />
              <FilterBar />
              {tab.content === "empty" ? (
                <TasksEmpty
                  action={
                    context.source.capabilities.create ? "New item" : null
                  }
                  description="Add an item to start the list."
                  icon={<ListChecksIcon />}
                  onAction={() => context.setAdding(true)}
                  title={`Nothing in ${context.source.title} yet`}
                />
              ) : null}
              {tab.content === "noMatch" ? (
                <TasksEmpty
                  action="Clear filters"
                  description="Filters or search hide every item in this list."
                  icon={<FunnelSimpleIcon />}
                  onAction={tab.clearAll}
                  title="No items match"
                />
              ) : null}
              {tab.content === "table" ? (
                <div className="px-6">
                  <TaskTable
                    applied={tab.applied}
                    canCreate={context.source.capabilities.create}
                    edit={context.edit}
                    label={context.source.title}
                    selected={tab.pane?.task.id ?? null}
                    view={context.view}
                  />
                </div>
              ) : null}
            </SkeletonScope>
          </div>
        </SidePane.Layout>
      </WithMembers>
    </TasksContext>
  );
}
