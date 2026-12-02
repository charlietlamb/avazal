import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON as ICON } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import {
  ArrowsLeftRightIcon,
  PencilSimpleIcon,
  SlidersHorizontalIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { choiceIcon } from "@/components/tasks/cells/field-icon";
import { DisabledHint } from "@/components/tasks/fields/disabled-hint";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceOf,
  choiceUnavailable,
  deleteBlocked,
  retypeBlocked,
  TODO_FIELD_CHOICES,
  type TodoTaskField,
  typeChange,
} from "@/tasks/fields/todo-fields";

export function TodoFieldHead({
  anchor,
  field,
}: {
  readonly anchor: () => Element | null;
  readonly field: TodoTaskField;
}) {
  const { source, setFieldEdit } = useTasks("source", "setFieldEdit");
  const edit = (rename: boolean) => {
    const at = anchor();
    if (at !== null) {
      setFieldEdit({ _tag: "Edit", anchor: at, field, rename });
    }
  };
  return (
    <>
      <div className="flex flex-col gap-0.5 px-2 pt-1.5 pb-2">
        <span className="truncate font-medium text-ink text-label leading-4.5">
          {field.name}
        </span>
        <span className="text-ink-faint text-xs leading-4">
          {choiceOf(field.type).label}
          {field.origin === "avazal" ? " · Only in Avazal" : null}
        </span>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => edit(true)}>
        <span className={ICON}>
          <PencilSimpleIcon />
        </span>
        Rename
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => edit(false)}>
        <span className={ICON}>
          <SlidersHorizontalIcon />
        </span>
        Edit field
        <span className="ml-auto text-ink-subtle text-xs">
          {retypeBlocked(source, field) === null ? "Type, views" : "Views"}
        </span>
      </DropdownMenuItem>
    </>
  );
}

export function TodoFieldTail({ field }: { readonly field: TodoTaskField }) {
  const { saveField, setFieldEdit, source } = useTasks(
    "saveField",
    "setFieldEdit",
    "source"
  );
  const retype = retypeBlocked(source, field);
  const remove = deleteBlocked(field);
  const current = choiceOf(field.type);
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DisabledHint reason={retype}>
          <DropdownMenuSubTrigger className="w-full" disabled={retype !== null}>
            <span className={ICON}>
              <ArrowsLeftRightIcon />
            </span>
            Change type
          </DropdownMenuSubTrigger>
        </DisabledHint>
        <DropdownMenuSubContent>
          {TODO_FIELD_CHOICES.filter((choice) => choice !== current).map(
            (choice) => {
              const Icon = choiceIcon(choice);
              const reason = choiceUnavailable(choice, source.fields);
              return (
                <DisabledHint key={choice.id} reason={reason}>
                  <DropdownMenuItem
                    disabled={reason !== null}
                    onClick={() =>
                      saveField({ field, ...typeChange(choice, field.type) })
                    }
                  >
                    <Icon aria-hidden />
                    {choice.label}
                  </DropdownMenuItem>
                </DisabledHint>
              );
            }
          )}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DisabledHint reason={remove}>
        <DropdownMenuItem
          className="text-destructive"
          disabled={remove !== null}
          onClick={() => setFieldEdit({ _tag: "Delete", field })}
        >
          <span className={ICON}>
            <TrashIcon className="text-destructive" />
          </span>
          Delete field
        </DropdownMenuItem>
      </DisabledHint>
    </>
  );
}
