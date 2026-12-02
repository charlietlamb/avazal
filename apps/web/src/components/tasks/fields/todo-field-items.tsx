import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON as ICON } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import {
  ArrowsClockwiseIcon,
  ArrowsLeftRightIcon,
  PencilSimpleIcon,
  SlidersHorizontalIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { choiceIcon } from "@/components/tasks/cells/field-icon";
import { DisabledHint } from "@/components/tasks/fields/disabled-hint";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  choiceOf,
  choiceUnavailable,
  deleteBlocked,
  renameBlocked,
  retypeBlocked,
  syncBlocked,
  TODO_FIELD_CHOICES,
  typeChange,
} from "@/tasks/fields/todo-fields";

export function TodoFieldHead({
  anchor,
  field,
}: {
  readonly anchor: () => Element | null;
  readonly field: TaskField;
}) {
  const { source, setFieldEdit } = useTasks("source", "setFieldEdit");
  const canAskSlack = useSurfacesBackend().canAskSlack();
  const locked = renameBlocked(field, canAskSlack);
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
      <DisabledHint reason={locked}>
        <DropdownMenuItem
          className="w-full"
          disabled={locked !== null}
          onClick={() => edit(true)}
        >
          <span className={ICON}>
            <PencilSimpleIcon />
          </span>
          Rename
        </DropdownMenuItem>
      </DisabledHint>
      <DisabledHint reason={locked}>
        <DropdownMenuItem
          className="w-full"
          disabled={locked !== null}
          onClick={() => edit(false)}
        >
          <span className={ICON}>
            <SlidersHorizontalIcon />
          </span>
          Edit field
          <span className="ml-auto text-ink-subtle text-xs">
            {retypeBlocked(source, field, canAskSlack) === null
              ? "Type, views"
              : "Views"}
          </span>
        </DropdownMenuItem>
      </DisabledHint>
    </>
  );
}

function SyncItem({ field }: { readonly field: TaskField }) {
  const { setFieldEdit } = useTasks("setFieldEdit");
  const reason = syncBlocked(field);
  return (
    <DisabledHint reason={reason}>
      <DropdownMenuItem
        className="w-full"
        disabled={reason !== null}
        onClick={() => setFieldEdit({ _tag: "Sync", field })}
      >
        <span className={ICON}>
          <ArrowsClockwiseIcon />
        </span>
        Sync to Slack…
      </DropdownMenuItem>
    </DisabledHint>
  );
}

export function TodoFieldTail({ field }: { readonly field: TaskField }) {
  const { saveField, setFieldEdit, source } = useTasks(
    "saveField",
    "setFieldEdit",
    "source"
  );
  const canAskSlack = useSurfacesBackend().canAskSlack();
  const retype = retypeBlocked(source, field, canAskSlack);
  const remove = deleteBlocked(field, canAskSlack);
  const current = choiceOf(field.type);
  return (
    <>
      {field.origin === "avazal" && canAskSlack ? (
        <SyncItem field={field} />
      ) : null}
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
          className="w-full text-destructive"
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
