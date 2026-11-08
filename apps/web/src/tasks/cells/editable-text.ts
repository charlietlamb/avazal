import {
  blockInlines,
  type Inline,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import type { FieldValue } from "@avazal/schema/tasks/tasks";
import { sameValue, valueInput } from "@/tasks/cells/value-input";
import type { NameOf } from "@/tasks/filters/field-keys";

const inlineText = (inline: Inline, nameOf: NameOf) => {
  switch (inline._tag) {
    case "MemberMention":
      return `@${nameOf(inline.memberId)}`;
    case "Link":
      return inline.text ?? inline.url;
    default:
      return plainText({ blocks: [{ _tag: "Section", inlines: [inline] }] });
  }
};

/* Mentions read as names while editing; an unchanged edit is not saved, so they survive. */
export const editableText = (value: FieldValue, nameOf: NameOf) =>
  value._tag === "Text"
    ? value.rich.blocks
        .map((block) =>
          blockInlines(block)
            .map((inline) => inlineText(inline, nameOf))
            .join("")
        )
        .join("\n")
    : valueInput(value);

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
