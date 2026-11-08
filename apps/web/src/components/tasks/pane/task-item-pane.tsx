import type { Conversation } from "@avazal/schema/chat/chat";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { XIcon } from "@phosphor-icons/react";
import type { TaskItem } from "@/chat/surfaces/task-item";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskPane } from "@/components/tasks/pane/task-pane";
import { TasksContext } from "@/components/tasks/tasks-context";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";

const STAY = () => undefined;

function UnavailableItem({ onClose }: { readonly onClose: () => void }) {
  return (
    <SidePane
      aria-label="Item details"
      className="border-transparent border-l bg-panel"
    >
      <SidePane.Header size="pane">
        <SidePane.Header.Actions className="ml-auto">
          <IconButton aria-label="Close" onClick={onClose}>
            <XIcon />
          </IconButton>
        </SidePane.Header.Actions>
      </SidePane.Header>
      <div className="flex flex-1 justify-center px-5 pt-12">
        <EmptyState variant="pane">
          <EmptyState.Title>This item isn't available</EmptyState.Title>
        </EmptyState>
      </div>
    </SidePane>
  );
}

export function TaskItemPane({
  conversation,
  item,
}: {
  readonly conversation: Conversation;
  readonly item: TaskItem;
}) {
  const tab = useTasksTab(conversation, item.fileId, 0);
  const [placeholder] = tab.context.source.tasks;
  if (!tab.enabled) {
    return <UnavailableItem onClose={tab.close} />;
  }
  if (tab.loading && tab.error === null && placeholder !== undefined) {
    return (
      <TasksContext value={tab.context}>
        <SkeletonScope loading>
          <TaskPane
            onClose={tab.close}
            onStep={STAY}
            position={{ first: true, label: "Loading item", last: true }}
            task={placeholder}
          />
        </SkeletonScope>
      </TasksContext>
    );
  }
  if (tab.pane === null) {
    return <UnavailableItem onClose={tab.close} />;
  }
  return (
    <TasksContext value={tab.context}>
      <WithMembers members={tab.context.source.members}>
        <TaskPane {...tab.pane} />
      </WithMembers>
    </TasksContext>
  );
}
