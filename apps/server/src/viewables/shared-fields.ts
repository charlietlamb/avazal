import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import type { SharedField } from "@avazal/schema/refs/viewable-share";
import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { Record } from "effect";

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

const namesOf = (source: TaskSource): NameOf => {
  const names = new Map(
    source.members.map((member) => [
      member.externalId,
      member.displayName ?? member.name,
    ])
  );
  return (id) => names.get(id);
};

export const sharedFields = (
  source: TaskSource,
  task: Task
): readonly SharedField[] => {
  const nameOf = namesOf(source);
  return source.fields.flatMap((field) => {
    const value = task.values[field.id];
    const text =
      field.role === "title" || field.role === "done" || value === undefined
        ? ""
        : valueText(field, value, nameOf).trim();
    return text === "" ? [] : [{ name: field.name, value: text }];
  });
};

const publicValue = (value: FieldValue, nameOf: NameOf): FieldValue => {
  switch (value._tag) {
    case "Text":
      return {
        _tag: "Text",
        rich: plainRichText(plainText(value.rich, nameOf)),
      };
    case "Refs":
    case "Contact":
      return EMPTY_VALUE;
    case "Choices":
    case "People":
    case "Date":
    case "Number":
    case "Checkbox":
    case "Link":
    case "Agent":
    case "Empty":
      return value;
    default:
      return value satisfies never;
  }
};

const publicTask = ({ work: _work, ...task }: Task, nameOf: NameOf): Task => ({
  ...task,
  values: Record.map(task.values, (value) => publicValue(value, nameOf)),
});

export const publicSource = (source: TaskSource): TaskSource => {
  const nameOf = namesOf(source);
  return {
    ...source,
    link: null,
    capabilities: { create: false, comments: "none" },
    fields: source.fields.map((field) => ({ ...field, editable: false })),
    members: source.members.map((member) => ({
      ...member,
      email: null,
      title: null,
    })),
    tasks: source.tasks
      .filter((task) => task.archived !== true)
      .map((task) => publicTask(task, nameOf)),
  };
};
