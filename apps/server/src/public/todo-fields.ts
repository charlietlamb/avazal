import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type FieldKind,
  type FieldRole,
  type FieldValue,
  fieldWithRole,
  type TaskField,
  type TaskValueUpdate,
} from "@avazal/schema/tasks/tasks";
import { Either } from "effect";

const fieldFor = (
  fields: readonly TaskField[],
  role: FieldRole,
  kind: FieldKind,
  value: FieldValue
): Either.Either<TaskValueUpdate, ChatRejected> => {
  const field = fieldWithRole(fields, role);
  return field?.editable && field.type._tag === kind
    ? Either.right({ fieldId: field.id, value })
    : Either.left(
        new ChatRejected({
          reason: `This list has no ${role} ${kind.toLowerCase()} field you can edit. Set the field you want with lists_item_update.`,
        })
      );
};

export const doneUpdate = (fields: readonly TaskField[], checked: boolean) =>
  fieldFor(fields, "done", "Checkbox", { _tag: "Checkbox", checked });

export const assigneeUpdate = (
  fields: readonly TaskField[],
  ids: readonly ExternalId[]
) =>
  fieldFor(
    fields,
    "assignee",
    "Person",
    ids.length === 0 ? { _tag: "Empty" } : { _tag: "People", ids }
  );
