import { type ComponentType, useState } from "react";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";

export function LazyEditor({
  editor: Editor,
  ...props
}: EditorProps & { readonly editor: ComponentType<EditorProps> }) {
  const [armed, setArmed] = useState(false);
  if (armed) {
    return <Editor {...props} opened />;
  }
  return (
    <button
      aria-label={props.label}
      className={props.lane}
      data-cell={props.cell}
      data-design={props.design}
      onClick={() => setArmed(true)}
      type="button"
    >
      {props.view}
    </button>
  );
}
