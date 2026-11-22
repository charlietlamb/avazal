import { ExternalId } from "@avazal/schema/chat/ids";
import { EMPTY_VALUE } from "@avazal/schema/tasks/tasks";
import type { EditorProps } from "@/components/tasks/cells/editors/editor-props";
import { PeopleView } from "@/components/tasks/cells/people-view";
import { PickerMenu } from "@/components/tasks/menus/picker-menu";
import { useTasks } from "@/components/tasks/tasks-context";

export function PersonEditor({
  cell,
  design,
  field,
  lane,
  opened,
  save,
  value,
  view,
}: EditorProps) {
  const { people } = useTasks("people");
  return (
    <PickerMenu
      cell={cell}
      defaultOpen={opened}
      design={design}
      lane={lane}
      multi={field.type._tag === "Person" && field.type.multi}
      onChange={(ids) =>
        save(
          ids.length === 0
            ? EMPTY_VALUE
            : { _tag: "People", ids: ids.map((id) => ExternalId.make(id)) }
        )
      }
      options={people.map((person) => ({
        id: person.externalId,
        label: (
          <span className="flex min-w-0 items-center gap-2">
            <PeopleView ids={[person.externalId]} />
          </span>
        ),
        text: person.name,
      }))}
      search="Find a person"
      selected={value._tag === "People" ? value.ids : []}
    >
      {view}
    </PickerMenu>
  );
}
