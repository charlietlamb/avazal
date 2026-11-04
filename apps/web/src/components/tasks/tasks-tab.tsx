import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { SidePane } from "@avazal/ui/components/side-pane";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { FilterBar } from "@/components/tasks/filter-bar";
import { LargeFilterGlyph, ListGlyph } from "@/components/tasks/sheet-icons";
import { TaskPane } from "@/components/tasks/task-pane";
import { TaskTable } from "@/components/tasks/task-table";
import { TasksContext } from "@/components/tasks/tasks-context";
import { TasksEmpty } from "@/components/tasks/tasks-empty";
import { TasksFailed } from "@/components/tasks/tasks-failed";
import { TasksToolbar } from "@/components/tasks/tasks-toolbar";
import { TasksUnavailable } from "@/components/tasks/tasks-unavailable";
import { useMeasuredWidth } from "@/components/tasks/use-measured-width";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";
import { fitLanes } from "@/tasks/sheet-lanes";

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
  const { measure, width } = useMeasuredWidth();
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
  const lanes = tab.applied.fields.filter((field) => field.role !== "title");
  return (
    <TasksContext value={context}>
      <WithMembers members={context.source.members}>
        <div
          className="flex min-h-0 min-w-0 flex-1 overflow-clip"
          data-design="todo-sheet"
        >
          <SidePane.Layout
            pane={tab.pane === null ? null : <TaskPane {...tab.pane} />}
          >
            <div
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              data-design="todo-body"
              ref={measure}
            >
              <TasksToolbar
                applied={tab.applied}
                loading={tab.loading}
                narrowed={tab.narrowed}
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
                  icon={<ListGlyph />}
                  onAction={() => context.setAdding(true)}
                  title={`Nothing in ${context.source.title} yet`}
                />
              ) : null}
              {tab.content === "noMatch" ? (
                <TasksEmpty
                  action="Clear filters"
                  description="Filters or search hide every item in this list."
                  icon={<LargeFilterGlyph />}
                  onAction={tab.clearAll}
                  title="No items match"
                />
              ) : null}
              {tab.content === "table" ? (
                <div className="min-h-0 flex-1 overflow-y-auto pb-12 [scrollbar-gutter:stable]">
                  <TaskTable
                    applied={tab.applied}
                    filtered={tab.narrowed}
                    fit={fitLanes(lanes, width)}
                    loading={tab.loading}
                  />
                </div>
              ) : null}
            </div>
          </SidePane.Layout>
        </div>
      </WithMembers>
    </TasksContext>
  );
}
