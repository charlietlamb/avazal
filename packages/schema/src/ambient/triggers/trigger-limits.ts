import type { Filter } from "@avazal/search/filters/filter";

export const MAX_TRIGGER_ROUTES = 10;

export const MAX_SCHEDULE_READS = 50;

export const MAX_CONDITION_VALUES = 50;

export const MAX_CONDITION_TEXT = 200;

export const MAX_REF_ID = 200;

export const withinBounds = ({ op }: Filter) => {
  switch (op._tag) {
    case "Is":
    case "IsNot":
      return (
        op.values.length <= MAX_CONDITION_VALUES &&
        op.values.every((value) => value.length <= MAX_CONDITION_TEXT)
      );
    case "Contains":
      return op.text.length <= MAX_CONDITION_TEXT;
    default:
      return true;
  }
};
