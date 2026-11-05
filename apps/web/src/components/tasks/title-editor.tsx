import { plainText } from "@avazal/schema/chat-rich-text";
import type { FieldValue } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { KeyHints } from "@/components/tasks/key-hints";
import { parseValueInput, sameValue } from "@/tasks/value-input";

const EDITOR = {
  row: "absolute top-0 -right-3 z-20 gap-1.5 rounded-md bg-raised px-2 pt-1.75 pb-1.5 shadow-dropdown ring-1 ring-ring",
  pane: "-mx-2 -my-1.5 min-w-0 flex-1 gap-1.5 rounded-md bg-raised px-2 py-1.5 ring-1 ring-ring",
} as const;

const TEXT = {
  row: "text-label leading-4.5",
  pane: "font-medium text-title leading-5.5",
} as const;

export type TitleEditorPlace = keyof typeof EDITOR;

export function TitleEditor({
  className,
  onCancel,
  onSave,
  place,
  value,
}: {
  readonly className?: string;
  readonly onCancel: () => void;
  readonly onSave: (value: FieldValue) => void;
  readonly place: TitleEditorPlace;
  readonly value: FieldValue | undefined;
}) {
  const initial = value?._tag === "Text" ? plainText(value.rich) : "";
  const commit = (raw: string) => {
    const next = parseValueInput("Text", raw, 0);
    if (next === null || sameValue(value, next)) {
      onCancel();
      return;
    }
    onSave(next);
  };
  return (
    <span
      className={cn("flex flex-col", EDITOR[place], className)}
      data-design="todo-title-editor"
    >
      <textarea
        aria-label="Rename item"
        autoFocus
        className={cn(
          "field-sizing-content w-full resize-none bg-transparent text-ink outline-none [overflow-wrap:anywhere]",
          TEXT[place]
        )}
        defaultValue={initial}
        onBlur={onCancel}
        onFocus={(event) => {
          const end = event.currentTarget.value.length;
          event.currentTarget.setSelectionRange(end, end);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            commit(event.currentTarget.value);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
        rows={1}
      />
      <KeyHints save="Save" />
    </span>
  );
}
