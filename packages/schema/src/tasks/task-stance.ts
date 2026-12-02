import type { ItemMove } from "./item-move";
import {
  type FieldValue,
  fieldWithRole,
  optionsOf,
  type TaskField,
  type TaskValueUpdate,
} from "./tasks";
import { checkboxOnly, progressOf, TODO_PROGRESS_FIELD } from "./todo-progress";

export type Stance = "open" | "doing" | "blocked" | "done" | "canceled";

type Values = Readonly<Record<string, FieldValue>>;

const BLOCKED = /\bblock(ed|er|ing)?\b|\bstuck\b|\bon hold\b|\bwaiting\b/i;

const MOVE_ENDS: Readonly<Record<ItemMove, readonly Stance[]>> = {
  done: ["done"],
  doing: ["doing", "open"],
  blocked: ["blocked"],
  reopen: ["open", "doing", "blocked"],
  none: [],
};

const MOVE_WORDS: Readonly<Record<ItemMove, string>> = {
  done: "it is done",
  doing: "work on it is under way",
  blocked: "it is blocked",
  reopen: "it needs doing again",
  none: "nothing that changes its status",
};

const choiceStance = (
  field: TaskField,
  value: FieldValue | undefined
): Stance => {
  const chosen =
    value?._tag === "Choices"
      ? optionsOf(field).find(({ id }) => value.ids.includes(id))
      : undefined;
  if (chosen?.group === "done" || chosen?.group === "canceled") {
    return chosen.group;
  }
  if (chosen !== undefined && BLOCKED.test(chosen.label)) {
    return "blocked";
  }
  return chosen?.group === "doing" ? "doing" : "open";
};

export const stanceOf = (
  fields: readonly TaskField[],
  values: Values
): Stance | null => {
  const checkbox = fieldWithRole(fields, "done");
  if (checkbox !== undefined) {
    const value = values[checkbox.id];
    if (value?._tag === "Checkbox" && value.checked) {
      return "done";
    }
    const progress = checkboxOnly(fields)
      ? progressOf(values[TODO_PROGRESS_FIELD])
      : undefined;
    switch (progress) {
      case "in_progress":
        return "doing";
      case "blocked":
        return "blocked";
      default:
        return "open";
    }
  }
  const status = fieldWithRole(fields, "status");
  return status === undefined ? null : choiceStance(status, values[status.id]);
};

export const withUpdates = (
  values: Values,
  updates: readonly TaskValueUpdate[]
): Values => ({
  ...values,
  ...Object.fromEntries(updates.map(({ fieldId, value }) => [fieldId, value])),
});

export const fitsMove = (move: ItemMove, before: Stance, after: Stance) =>
  before === after || MOVE_ENDS[move].includes(after);

export const moveWords = (move: ItemMove) => MOVE_WORDS[move];
