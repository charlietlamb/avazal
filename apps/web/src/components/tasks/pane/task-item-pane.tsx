import type { Conversation } from "@avazal/schema/chat/chat";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { LockSimpleIcon, XIcon } from "@phosphor-icons/react";
import type { TaskItem } from "@/chat/surfaces/task-item";
import { seededTaskPreview } from "@/chat/surfaces/task-preview";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { FieldOverlays } from "@/components/tasks/fields/field-overlays";
import { TaskPage } from "@/components/tasks/page/task-page";
import {
  TaskPane,
  type TaskPanePosition,
} from "@/components/tasks/pane/task-pane";
import { TaskDeleteConfirmation } from "@/components/tasks/task-delete-confirmation";
import { TasksContext } from "@/components/tasks/tasks-context";
import { useTasksTab } from "@/components/tasks/use-tasks-tab";
import { usePaneId } from "@/panes/pane-context";

const STAY = () => undefined;
const UNPLACED: TaskPanePosition = { first: true, label: "", last: true };

function UnavailableItem({ onClose }: { readonly onClose: () => void }) {
  const inPane = usePaneId() !== null;
  return (
    <SidePane
      aria-label="Item details"
      className="border-transparent border-l bg-panel"
    >
      {inPane ? null : (
        <SidePane.Header size="pane">
          <SidePane.Header.Actions className="ml-auto">
            <IconButton aria-label="Close" onClick={onClose}>
              <XIcon />
            </IconButton>
          </SidePane.Header.Actions>
        </SidePane.Header>
      )}
      <div className="flex flex-1 items-center justify-center px-10 pb-11">
        <EmptyState variant="pane">
          <EmptyState.Icon>
            <LockSimpleIcon />
          </EmptyState.Icon>
          <EmptyState.Title>
            You don’t have access to this todo
          </EmptyState.Title>
          <EmptyState.Description>
            It’s in a private channel you’re not in, or it no longer exists.
          </EmptyState.Description>
          <EmptyState.Actions>
            <Button onClick={onClose} size="sm" variant="line">
              Close
            </Button>
          </EmptyState.Actions>
        </EmptyState>
      </div>
    </SidePane>
  );
}

function TaskItemSurface({
  conversation,
  item,
  pinned = false,
  surface: Surface,
}: {
  readonly conversation: Conversation;
  readonly item: TaskItem;
  readonly pinned?: boolean;
  readonly surface: typeof TaskPane;
}) {
  const tab = useTasksTab(
    conversation,
    item.fileId,
    pinned ? item.itemId : null
  );
  const [placeholder] = tab.context.source.tasks;
  const seeded = seededTaskPreview(item);
  if (!tab.enabled) {
    return <UnavailableItem onClose={tab.close} />;
  }
  if (tab.loading && tab.error === null && seeded !== undefined) {
    const source = {
      ...tab.context.source,
      title: seeded.sourceTitle ?? tab.context.source.title,
      fields: seeded.fields,
      tasks: [seeded.task],
      capabilities: { create: false, comments: "native" as const },
    };
    return (
      <TasksContext
        value={{
          ...tab.context,
          doneField: fieldWithRole(seeded.fields, "done"),
          source,
        }}
      >
        <Surface
          onClose={tab.close}
          onStep={STAY}
          position={UNPLACED}
          task={seeded.task}
        />
      </TasksContext>
    );
  }
  if (tab.loading && tab.error === null && placeholder !== undefined) {
    return (
      <TasksContext value={tab.context}>
        <SkeletonScope loading>
          <Surface
            onClose={tab.close}
            onStep={STAY}
            position={UNPLACED}
            task={placeholder}
          />
        </SkeletonScope>
      </TasksContext>
    );
  }
  return (
    <TasksContext value={tab.context}>
      <WithMembers members={tab.context.source.members}>
        {tab.pane === null ? (
          <UnavailableItem onClose={tab.close} />
        ) : (
          <Surface {...tab.pane} />
        )}
        <TaskDeleteConfirmation deletion={tab.deletion} />
        <FieldOverlays />
      </WithMembers>
    </TasksContext>
  );
}

type TaskItemProps = Omit<Parameters<typeof TaskItemSurface>[0], "surface">;

export function TaskItemPane(props: TaskItemProps) {
  return <TaskItemSurface {...props} surface={TaskPane} />;
}

export function TaskItemPage(props: TaskItemProps) {
  return <TaskItemSurface {...props} surface={TaskPage} />;
}
