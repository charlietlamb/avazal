import { expect, test } from "bun:test";
import type { FieldValue } from "@avazal/schema/tasks/tasks";
import { editableText, isEdited } from "./editable-text";
import { parseValueInput } from "./value-input";

test("title editing displays standard emoji, preserves custom tokens, and saves edits", () => {
  const value: FieldValue = {
    _tag: "Text",
    rich: {
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Emoji", name: "nerd_face" },
            { _tag: "Emoji", name: "wave", skinTone: 4 },
            { _tag: "Emoji", name: "party_parrot" },
          ],
        },
      ],
    },
  };
  const initial = editableText(value, () => "");
  expect(initial).toBe("🤓👋🏽:party_parrot:");
  expect(
    isEdited({
      initial,
      raw: initial,
      value,
      next: parseValueInput("Text", initial, 2026) ?? { _tag: "Empty" },
    })
  ).toBe(false);
  const raw = `${initial} edited`;
  const next = parseValueInput("Text", raw, 2026) ?? { _tag: "Empty" };
  expect(isEdited({ initial, raw, value, next })).toBe(true);
  expect(editableText(next, () => "")).toBe(raw);
});
