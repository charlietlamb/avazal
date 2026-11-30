import type { SharedField } from "@avazal/schema/refs/viewable-share";
import { FieldGrid } from "@avazal/ui/components/field-grid/field-grid";
import { CheckCircleIcon, CircleIcon } from "@phosphor-icons/react";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";

export function SharedTodo({
  done,
  fields,
  title,
}: {
  readonly done: boolean;
  readonly fields: readonly SharedField[];
  readonly title: string;
}) {
  const Status = done ? CheckCircleIcon : CircleIcon;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10">
      <div className="flex w-170 max-w-full flex-col gap-5">
        <CanvasTitle>{title}</CanvasTitle>
        <span
          className="flex items-center gap-1.5 text-ink-muted text-label"
          data-shared-status={done ? "done" : "open"}
        >
          <Status
            className="size-4 text-icon"
            weight={done ? "fill" : "bold"}
          />
          {done ? "Done" : "Open"}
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
