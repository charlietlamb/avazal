import { plainText } from "../chat/messages/rich-text";
import {
  EMPTY_VALUE,
  type FieldValue,
  fieldWithRole,
  optionsOf,
  type Task,
  type TaskField,
} from "./tasks";

export interface FieldChange {
  readonly fieldId: string;
  readonly previous: FieldValue;
  readonly value: FieldValue;
}

const valueLabel = (field: TaskField, value: FieldValue): string => {
  switch (value._tag) {
    case "Choices":
      return optionsOf(field)
        .filter(({ id }) => value.ids.includes(id))
        .map(({ label }) => label)
        .join(", ");
    case "Checkbox":
      return value.checked ? "done" : "not done";
    case "Text":
      return plainText(value.rich);
    case "Empty":
      return "empty";
    case "People":
    case "Date":
    case "Number":
    case "Link":
    case "Contact":
    case "Refs":
    case "Agent":
      return "changed";
    default:
      return value satisfies never;
  }
};

const titleOf = (fields: readonly TaskField[], task: Task) => {
  const title = fieldWithRole(fields, "title");
  const value =
    title === undefined ? EMPTY_VALUE : (task.values[title.id] ?? EMPTY_VALUE);
  return value._tag === "Text" ? plainText(value.rich) : "";
};

export const changeSummary = (
  fields: readonly TaskField[],
  task: Task,
  changes: readonly FieldChange[]
) => {
  const moves = changes.map(({ fieldId, previous, value }) => {
    const field = fields.find(({ id }) => id === fieldId);
    return field === undefined
      ? "changed"
      : `${valueLabel(field, previous)} → ${valueLabel(field, value)}`;
  });
  return `${titleOf(fields, task)}: ${moves.join(", ")}`;
};
