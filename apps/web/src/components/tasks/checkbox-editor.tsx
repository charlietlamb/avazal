import type { EditorProps } from "@/components/tasks/editor-props";
import { CELL_BUTTON } from "@/components/tasks/picker-menu";

export function CheckboxEditor({ field, save, value, view }: EditorProps) {
  const checked = value._tag === "Checkbox" && value.checked;
  return (
    <button
      aria-label={`${field.name}: ${checked ? "done" : "not done"}`}
      className={CELL_BUTTON}
      onClick={() => save({ _tag: "Checkbox", checked: !checked })}
      type="button"
    >
      {view}
    </button>
  );
}
