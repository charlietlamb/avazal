import {
  EMPTY_VALUE,
  type FieldType,
  type FieldValue,
  type TaskField,
  valueFits,
} from "@avazal/schema/tasks/tasks";

const knownChoices = (type: FieldType, ids: readonly string[]) =>
  type._tag === "Choice"
    ? ids.filter((id) => type.options.some((option) => option.id === id))
    : ids;

export const shownValue = (
  field: TaskField,
  value: FieldValue | undefined
): FieldValue => {
  if (value === undefined || !valueFits(field.type, value)) {
    return EMPTY_VALUE;
  }
  switch (value._tag) {
    case "Choices": {
      const ids = knownChoices(field.type, value.ids);
      if (ids.length === 0) {
        return EMPTY_VALUE;
      }
      return ids.length === value.ids.length ? value : { _tag: "Choices", ids };
    }
    case "People":
      return value.ids.length === 0 ? EMPTY_VALUE : value;
    case "Refs":
      return value.refs.length === 0 ? EMPTY_VALUE : value;
    case "Text":
    case "Date":
    case "Number":
    case "Checkbox":
    case "Link":
    case "Contact":
    case "Agent":
    case "Empty":
      return value;
    default:
      return value satisfies never;
  }
};

export const isBlankValue = (field: TaskField, value: FieldValue | undefined) =>
  field.type._tag !== "Checkbox" && shownValue(field, value)._tag === "Empty";
