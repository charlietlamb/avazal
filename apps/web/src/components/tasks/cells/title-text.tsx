import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { TitleLinkGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import { FieldView } from "@/components/tasks/cells/field-view";
import { useTasks } from "@/components/tasks/tasks-context";
import { withoutProtocol } from "@/tasks/links/long-ids";

const onlyLink = (value: FieldValue): string | null => {
  const [block, ...others] = value._tag === "Text" ? value.rich.blocks : [];
  const [inline, ...rest] = block?._tag === "Section" ? block.inlines : [];
  return others.length === 0 && rest.length === 0 && inline?._tag === "Link"
    ? (inline.text ?? withoutProtocol(inline.url))
    : null;
};

export function TitleText({
  done,
  field,
  task,
}: {
  readonly done: boolean;
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { today } = useTasks("today");
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const link = onlyLink(value);
  if (value._tag === "Empty") {
    return <span className="truncate text-ink-subtle">Untitled</span>;
  }
  if (link === null) {
    return (
      <FieldView
        context={{ done, faint: done, place: "sheet", today }}
        field={field}
        value={value}
      />
    );
  }
  return (
    <>
      <TitleLinkGlyph className="shrink-0 text-ink-faint" />
      <span
        className={cn(
          "truncate",
          done ? "text-ink-faint" : "text-ink-secondary"
        )}
      >
        {link}
      </span>
    </>
  );
}
