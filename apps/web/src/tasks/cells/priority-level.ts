import type { FieldType } from "@avazal/schema/tasks/tasks";

export type ChoiceType = Extract<FieldType, { readonly _tag: "Choice" }>;

const PRIORITY_LEVELS = 3;

export const priorityLevel = (type: ChoiceType, id: string) => {
  const index = type.options.findIndex((option) => option.id === id);
  return index === -1 ? 0 : Math.max(0, PRIORITY_LEVELS - index);
};
