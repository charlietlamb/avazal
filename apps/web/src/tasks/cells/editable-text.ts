import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import type { FieldValue } from "@avazal/schema/tasks/tasks";
import { sameValue, valueInput } from "@/tasks/cells/value-input";
import type { NameOf } from "@/tasks/filters/field-keys";

export const editableText = (value: FieldValue, nameOf: NameOf) =>
  value._tag === "Text" ? displayText(value.rich, nameOf) : valueInput(value);

export const isEdited = ({
  initial,
  next,
  raw,
  value,
}: {
  readonly initial: string;
  readonly next: FieldValue;
  readonly raw: string;
  readonly value: FieldValue;
}) => raw.trim() !== initial.trim() && !sameValue(value, next);
