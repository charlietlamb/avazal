import type { Conversation } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { LinkBreakIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import type { ListObject } from "@/components/shared/shared-api";
import { sharedListId } from "@/components/shared/shared-links";
import {
  TaskPane,
  type TaskPanePosition,
} from "@/components/tasks/pane/task-pane";
import { TasksContext } from "@/components/tasks/tasks-context";
import { TasksFailed } from "@/components/tasks/tasks-failed";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";

const STAY = () => undefined;
const UNPLACED: TaskPanePosition = { first: true, label: "", last: true };

export function SharedItemPage({
  conversation,
  item,
}: {
  readonly conversation: Conversation;
  readonly item: Extract<ListObject, { _tag: "Item" }>;
}) {
  const navigate = useNavigate();
  const tab = useTasksTab(conversation, item.fileId, 0);
  const { source } = tab.context;
  const task = tab.loading
    ? source.tasks[0]
    : source.tasks.find((entry) => entry.id === item.itemId);
  const toList = () =>
    navigate({ to: "/o/$id", params: { id: sharedListId(item) } });
  if (tab.error !== null) {
    return (
      <div className="flex flex-1 flex-col p-6">
        <TasksFailed error={tab.error} label={item.title} onRetry={tab.retry} />
      </div>
    );
  }
  if (task === undefined) {
    return (
      <div className="flex flex-1 items-center justify-center px-10 pb-11">
        <EmptyState variant="pane">
          <EmptyState.Icon>
            <LinkBreakIcon />
          </EmptyState.Icon>
          <EmptyState.Title>This item no longer exists</EmptyState.Title>
          <EmptyState.Description>
            It was deleted from the list in Slack.
          </EmptyState.Description>
        </EmptyState>
      </div>
    );
  }
  return (
    <TasksContext value={tab.context}>
      <WithMembers members={source.members}>
        <div className="mx-auto flex min-h-0 w-full max-w-200 flex-1 border-border border-x">
          <SkeletonScope loading={tab.loading}>
            <TaskPane
              onClose={toList}
              onStep={STAY}
              position={UNPLACED}
              task={task}
            />
          </SkeletonScope>
        </div>
      </WithMembers>
    </TasksContext>
  );
}
