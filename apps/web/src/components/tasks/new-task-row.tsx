import type { TaskField } from "@avazal/schema/tasks";
import { PlusIcon } from "@phosphor-icons/react";
import { InlineEditor } from "@/components/tasks/inline-editor";
import { useTasks } from "@/components/tasks/tasks-context";

export function NewTaskRow({ titleField }: { readonly titleField: TaskField }) {
  const { adding, create, setAdding, today } = useTasks();
  if (adding) {
    return (
      <span className="flex h-full w-80 max-w-full">
        <InlineEditor
          kind="Text"
          onCancel={() => setAdding(false)}
          onSave={(value) => {
            create({ [titleField.id]: value });
            setAdding(false);
          }}
          placeholder="Name the item, then press Enter"
          value={undefined}
          year={Number(today.slice(0, 4))}
        />
      </span>
    );
  }
  return (
    <button
      className="flex h-full items-center gap-2.5 text-ink-subtle text-label outline-none hover:text-ink-muted focus-visible:text-ink-muted"
      onClick={() => setAdding(true)}
      type="button"
    >
      <PlusIcon className="size-3.5" />
      New item
    </button>
  );
}
