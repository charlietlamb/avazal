import type { SharedField } from "@avazal/schema/refs/viewable-share";
import { FieldGrid } from "@avazal/ui/components/field-grid/field-grid";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import type { ReactNode } from "react";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";
import { completionStatus } from "@/tasks/todo-status";

export function SharedTodo({
  byline,
  done,
  fields,
  title,
}: {
  readonly byline: ReactNode;
  readonly done: boolean;
  readonly fields: readonly SharedField[];
  readonly title: string;
}) {
  const status = completionStatus(done);
  return (
    <div className="flex flex-col items-center px-5 pt-12 pb-10 sm:px-6">
      <div className="flex w-170 max-w-full flex-col gap-5">
        <div className="flex flex-col gap-3">
          <CanvasTitle>{title}</CanvasTitle>
          {byline}
        </div>
        <span
          className="flex items-center gap-1.5 text-ink-muted text-label"
          data-shared-status={done ? "done" : "open"}
        >
          <TodoStatusIcon status={status.group} />
          {status.label}
        </span>
        {fields.length === 0 ? null : (
          <FieldGrid size="block">
            {fields.map((field) => (
              <FieldGrid.Field key={field.name}>
                <FieldGrid.Label>{field.name}</FieldGrid.Label>
                <FieldGrid.Value>{field.value}</FieldGrid.Value>
              </FieldGrid.Field>
            ))}
          </FieldGrid>
        )}
      </div>
    </div>
  );
}
