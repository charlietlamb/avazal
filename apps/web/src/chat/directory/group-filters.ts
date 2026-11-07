import type { Usergroup } from "@avazal/schema/chat/chat";
import { matchesWords } from "@avazal/schema/match";
import { byText, type FilterOption } from "@/chat/directory/filter-option";

export type GroupSort = "az" | "za" | "most";

export const GROUP_SORT_OPTIONS: readonly FilterOption<GroupSort>[] = [
  { value: "az", label: "A to Z" },
  { value: "za", label: "Z to A" },
  { value: "most", label: "Most members" },
];

const SORTS: Readonly<
  Record<GroupSort, (left: Usergroup, right: Usergroup) => number>
> = {
  az: (left, right) => byText(left.name, right.name),
  za: (left, right) => byText(right.name, left.name),
  most: (left, right) =>
    right.memberIds.length - left.memberIds.length ||
    byText(left.name, right.name),
};

export const filterGroups = (
  groups: readonly Usergroup[],
  query: string,
  sort: GroupSort
): readonly Usergroup[] =>
  groups
    .filter((group) =>
      matchesWords(query, group.name, group.handle, group.description)
    )
    .toSorted(SORTS[sort]);
