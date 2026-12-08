import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  ChoiceOptionId,
  EMPTY_VALUE,
  type TaskField,
  TaskFieldId,
} from "@avazal/schema/tasks/tasks";
import { isBlankValue, shownValue } from "@/tasks/cells/shown-value";

const field = (type: TaskField["type"]): TaskField => ({
  id: TaskFieldId.make("F"),
  name: "F",
  type,
  role: null,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

const STATUS = field({
  _tag: "Choice",
  variant: "select",
  multi: true,
  options: [
    {
      id: ChoiceOptionId.make("doing"),
      label: "In progress",
      color: null,
      group: null,
    },
    {
      id: ChoiceOptionId.make("done"),
      label: "Done",
      color: null,
      group: null,
    },
  ],
});

describe("shownValue", () => {
  test("drops choice ids the schema no longer has", () => {
    expect(
      shownValue(STATUS, { _tag: "Choices", ids: ["gone", "doing"] })
    ).toEqual({ _tag: "Choices", ids: ["doing"] });
    expect(shownValue(STATUS, { _tag: "Choices", ids: ["gone"] })).toBe(
      EMPTY_VALUE
    );
    expect(isBlankValue(STATUS, { _tag: "Choices", ids: [] })).toBe(true);
  });

  test("a choice with no options shows nothing", () => {
    const stage = field({
      _tag: "Choice",
      variant: "select",
      multi: false,
      options: [],
    });
    expect(isBlankValue(stage, { _tag: "Choices", ids: ["x"] })).toBe(true);
  });

  test("values of the wrong kind and empty lists read as empty", () => {
    const person = field({ _tag: "Person", multi: true });
    expect(isBlankValue(person, { _tag: "People", ids: [] })).toBe(true);
    expect(isBlankValue(person, { _tag: "Number", value: 1 })).toBe(true);
    expect(
      isBlankValue(person, { _tag: "People", ids: [ExternalId.make("U0GONE")] })
    ).toBe(false);
    expect(isBlankValue(field({ _tag: "Number" }), undefined)).toBe(true);
  });

  test("a checkbox is never blank", () => {
    expect(isBlankValue(field({ _tag: "Checkbox" }), undefined)).toBe(false);
  });
});
