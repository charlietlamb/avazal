import type { Task } from "@avazal/schema/tasks";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { CaretDownIcon, CaretUpIcon, XIcon } from "@phosphor-icons/react";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { FieldCell } from "@/components/tasks/field-cell";
import { FieldIcon } from "@/components/tasks/field-icon";
import { TaskComments } from "@/components/tasks/task-comments";
import { useTasks } from "@/components/tasks/tasks-context";
import { TitleCell } from "@/components/tasks/title-cell";

export function TaskPane({
  onClose,
  onStep,
  position,
  task,
}: {
  readonly onClose: () => void;
  readonly onStep: (delta: number) => void;
  readonly position: string;
  readonly task: Task;
}) {
  const { source } = useTasks();
  const title = source.fields.find((field) => field.role === "title");
  const rest = source.fields.filter(
    (field) => field.role !== "title" && field.role !== "done"
  );
  return (
    <SidePane
      aria-label="Item details"
      className="border-border border-l bg-panel"
    >
      <SidePane.Header size="pane">
        <SidePane.Header.Title className="text-ink-muted text-xs">
          {position}
        </SidePane.Header.Title>
        <SidePane.Header.Actions>
          <IconButton aria-label="Previous item" onClick={() => onStep(-1)}>
            <CaretUpIcon />
          </IconButton>
          <IconButton aria-label="Next item" onClick={() => onStep(1)}>
            <CaretDownIcon />
          </IconButton>
          <ProviderLinkOut link={source.link} look="quiet" />
          <IconButton aria-label="Close" onClick={onClose}>
            <XIcon />
          </IconButton>
        </SidePane.Header.Actions>
      </SidePane.Header>
      <SidePane.Body className="gap-4 pb-4">
        {title === undefined ? null : (
          <div className="flex min-h-10 items-center px-3 text-title [&_.truncate]:whitespace-normal">
            <TitleCell field={title} openable={false} task={task} />
          </div>
        )}
        <dl className="flex flex-col px-3">
          {rest.map((field) => (
            <div className="flex min-h-8 items-center" key={field.id}>
              <dt className="flex w-32 shrink-0 items-center gap-2 px-2 text-ink-faint text-label">
                <FieldIcon field={field} />
                <span className="truncate">{field.name}</span>
              </dt>
              <dd className="flex h-8 min-w-0 flex-1 rounded-sm">
                <FieldCell field={field} task={task} />
              </dd>
            </div>
          ))}
        </dl>
        <TaskComments task={task} />
      </SidePane.Body>
    </SidePane>
  );
}
