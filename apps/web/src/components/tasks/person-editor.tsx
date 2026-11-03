import { ExternalId } from "@avazal/schema/chat-ids";
import { EMPTY_VALUE } from "@avazal/schema/tasks";
import type { EditorProps } from "@/components/tasks/editor-props";
import { PeopleView } from "@/components/tasks/people-view";
import { PickerMenu } from "@/components/tasks/picker-menu";
import { useTasks } from "@/components/tasks/tasks-context";

export function PersonEditor({ field, save, value, view }: EditorProps) {
  const { people } = useTasks();
  return (
    <PickerMenu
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
        label: <PeopleView ids={[person.externalId]} />,
      }))}
      selected={value._tag === "People" ? value.ids : []}
    >
      {view}
    </PickerMenu>
  );
}
