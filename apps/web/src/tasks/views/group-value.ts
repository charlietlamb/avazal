import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  FieldKind,
  FieldValue,
  TaskField,
} from "@avazal/schema/tasks/tasks";

const VALUES: Readonly<
  Record<FieldKind, ((key: string) => FieldValue) | null>
> = {
  Choice: (key) => ({ _tag: "Choices", ids: [key] }),
  Person: (key) => ({ _tag: "People", ids: [ExternalId.make(key)] }),
  Date: (key) => ({ _tag: "Date", date: key }),
  Checkbox: (key) => ({ _tag: "Checkbox", checked: key === "true" }),
  Text: null,
  Number: null,
  Rating: null,
  Vote: null,
  Link: null,
  Contact: null,
  Ref: null,
  Agent: null,
  Unknown: null,
};

export const groupValues = (
  field: TaskField | undefined,
  key: string | null
): Readonly<Record<string, FieldValue>> | null => {
  const value =
    field?.editable && key !== null
      ? VALUES[field.type._tag]?.(key)
      : undefined;
  return field === undefined || value === undefined
    ? null
    : { [field.id]: value };
};
