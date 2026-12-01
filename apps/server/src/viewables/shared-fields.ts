import type { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { SharedField } from "@avazal/schema/refs/viewable-share";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskSource,
} from "@avazal/schema/tasks/tasks";

type NameOf = (id: ExternalId) => string | undefined;

const valueText = (field: TaskField, value: FieldValue, nameOf: NameOf) => {
  switch (value._tag) {
    case "Text":
      return plainText(value.rich, nameOf);
    case "Choices": {
      const options = field.type._tag === "Choice" ? field.type.options : [];
      return value.ids
        .map((id) => options.find((option) => option.id === id)?.label ?? "")
        .join(", ");
    }
    case "People":
      return value.ids.map((id) => nameOf(id) ?? "Someone").join(", ");
    case "Date":
      return value.date;
    case "Number":
      return String(value.value);
    case "Checkbox":
      return value.checked ? "Yes" : "No";
    case "Link":
      return value.url;
    case "Contact":
      return value.value;
    case "Refs":
    case "Agent":
    case "Empty":
      return "";
    default:
      return value satisfies never;
  }
};

/* Plain text only: refs to messages, channels and records stay in the workspace. */
export const sharedFields = (
  source: TaskSource,
  task: Task
): readonly SharedField[] => {
  const names = new Map(
    source.members.map((member) => [
      member.externalId,
      member.displayName ?? member.name,
    ])
  );
  const nameOf: NameOf = (id) => names.get(id);
  return source.fields.flatMap((field) => {
    const value = task.values[field.id];
    const text =
      field.role === "title" || field.role === "done" || value === undefined
        ? ""
        : valueText(field, value, nameOf).trim();
    return text === "" ? [] : [{ name: field.name, value: text }];
  });
};
