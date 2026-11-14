import type { Member, Usergroup } from "@avazal/schema/chat/chat";
import {
  externalOrg,
  isInvitable,
  matchesMember,
  type Orgs,
} from "@/chat/channels/channel-admin";

const MAX_OPTIONS = 6;

type PersonState = "available" | "member" | "external";

export type PickerOption =
  | {
      readonly kind: "person";
      readonly member: Member;
      readonly state: PersonState;
    }
  | {
      readonly kind: "group";
      readonly group: Usergroup;
      readonly members: readonly Member[];
    };

export interface PickerInput {
  readonly existing: ReadonlySet<string>;
  readonly groups: readonly Usergroup[];
  readonly invitable?: (member: Member) => boolean;
  readonly orgs: Orgs;
  readonly people: readonly Member[];
  readonly picked: readonly Member[];
  readonly query: string;
}

const personState = (
  member: Member,
  existing: ReadonlySet<string>,
  orgs: Orgs
): PersonState => {
  if (existing.has(member.externalId)) {
    return "member";
  }
  return externalOrg(member, orgs) === null ? "available" : "external";
};

const RANK = { available: 0, group: 1, member: 2, external: 3 } as const;

const rankOf = (option: PickerOption) =>
  option.kind === "group" ? "group" : option.state;

export const pickerOptions = ({
  existing,
  groups,
  invitable = isInvitable,
  orgs,
  people,
  picked,
  query,
}: PickerInput): readonly PickerOption[] => {
  const needle = query.trim().toLowerCase();
  const pickedIds = new Set(picked.map((member) => member.externalId));
  const byId = new Map(people.map((member) => [member.externalId, member]));
  const persons = people
    .filter(
      (member) =>
        invitable(member) &&
        !pickedIds.has(member.externalId) &&
        matchesMember(member, needle)
    )
    .map(
      (member): PickerOption => ({
        kind: "person",
        member,
        state: personState(member, existing, orgs),
      })
    );
  const matchingGroups =
    needle === ""
      ? []
      : groups
          .filter(
            (group) =>
              group.handle.toLowerCase().includes(needle) ||
              group.name.toLowerCase().includes(needle)
          )
          .map(
            (group): PickerOption => ({
              kind: "group",
              group,
              members: group.memberIds.flatMap((memberId) => {
                const member = byId.get(memberId);
                return member !== undefined &&
                  invitable(member) &&
                  personState(member, existing, orgs) === "available" &&
                  !pickedIds.has(memberId)
                  ? [member]
                  : [];
              }),
            })
          );
  return [...persons, ...matchingGroups]
    .toSorted((left, right) => RANK[rankOf(left)] - RANK[rankOf(right)])
    .slice(0, MAX_OPTIONS);
};

export const isPickable = (option: PickerOption) =>
  option.kind === "group"
    ? option.members.length > 0
    : option.state === "available";

export const membersOf = (option: PickerOption): readonly Member[] =>
  option.kind === "group" ? option.members : [option.member];
