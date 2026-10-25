import type { ChatOrg, Member, Usergroup } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import {
  byText,
  type FilterOption,
} from "@/components/chat/directory/filter-option";

export type AccountType = "any" | "full" | "admins" | "guests";
export type PeopleSort = "az" | "za";

export interface PeopleFilter {
  readonly account: AccountType;
  readonly groupId: ExternalId | null;
  readonly sort: PeopleSort;
  readonly timeZone: string | null;
  readonly title: string | null;
}

export const NO_PEOPLE_FILTER: PeopleFilter = {
  account: "any",
  groupId: null,
  sort: "az",
  timeZone: null,
  title: null,
};

export const ACCOUNT_OPTIONS: readonly FilterOption<AccountType>[] = [
  { value: "any", label: "Any" },
  { value: "full", label: "Full members" },
  { value: "admins", label: "Admins" },
  { value: "guests", label: "Guests" },
];

export const PEOPLE_SORT_OPTIONS: readonly FilterOption<PeopleSort>[] = [
  { value: "az", label: "A to Z" },
  { value: "za", label: "Z to A" },
];

const ACCOUNT_MATCH: Readonly<
  Record<AccountType, (member: Member) => boolean>
> = {
  any: () => true,
  full: (member) => !member.guest,
  admins: (member) => member.admin,
  guests: (member) => member.guest,
};

export const isPerson = (member: Member) =>
  member.kind === "person" && !member.deleted;

const homeOrgId = (orgs: readonly ChatOrg[]) =>
  orgs.find((org) => org.isHome)?.externalId ?? null;

export const externalOrg = (member: Member, orgs: readonly ChatOrg[]) => {
  const home = homeOrgId(orgs);
  if (home === null || member.orgExternalId === null) {
    return null;
  }
  return member.orgExternalId === home
    ? null
    : (orgs.find((org) => org.externalId === member.orgExternalId) ?? null);
};

export const isExternal = (member: Member, orgs: readonly ChatOrg[]) =>
  externalOrg(member, orgs) !== null;

const distinct = (values: readonly (string | null)[]) =>
  [...new Set(values.filter((value) => value !== null && value !== ""))]
    .filter((value): value is string => value !== null)
    .toSorted(byText);

export const titleOptions = (people: readonly Member[]) =>
  distinct(people.map((member) => member.title));

export const timeZoneOptions = (people: readonly Member[]) =>
  distinct(people.map((member) => member.timeZone));

export const filterPeople = (
  people: readonly Member[],
  filter: PeopleFilter,
  groups: readonly Usergroup[]
): readonly Member[] => {
  const group =
    filter.groupId === null
      ? null
      : new Set(
          groups.find((candidate) => candidate.externalId === filter.groupId)
            ?.memberIds ?? []
        );
  const sorted = people
    .filter(isPerson)
    .filter((member) => filter.title === null || member.title === filter.title)
    .filter(
      (member) =>
        filter.timeZone === null || member.timeZone === filter.timeZone
    )
    .filter(ACCOUNT_MATCH[filter.account])
    .filter((member) => group === null || group.has(member.externalId))
    .toSorted((left, right) => byText(left.name, right.name));
  return filter.sort === "az" ? sorted : sorted.toReversed();
};
