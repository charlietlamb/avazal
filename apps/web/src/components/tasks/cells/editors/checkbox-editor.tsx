import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";

export function CheckboxEditor({
  cell,
  design,
  field,
  lane,
  save,
  value,
  view,
}: EditorProps) {
  const checked = value._tag === "Checkbox" && value.checked;
  return (
    <button
      aria-label={`${field.name}: ${checked ? "done" : "not done"}`}
      className={lane}
      data-cell={cell}
      data-design={design}
      onClick={() => save({ _tag: "Checkbox", checked: !checked })}
      type="button"
    >
      {view}
    </button>
  );
}
