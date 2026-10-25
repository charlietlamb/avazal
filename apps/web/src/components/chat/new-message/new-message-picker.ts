import type { Conversation, Member, Usergroup } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { includesText } from "@/components/chat/directory/filter-option";
import { isPerson } from "@/components/chat/directory/people-filters";

export const MAX_RECIPIENTS = 8;
const SECTION_LIMIT = 5;

export type PickerItem =
  | { readonly kind: "person"; readonly member: Member }
  | { readonly kind: "channel"; readonly conversation: Conversation }
  | {
      readonly kind: "group";
      readonly group: Usergroup;
      readonly adds: readonly Member[];
    };

export interface PickerSources {
  readonly channels: readonly Conversation[];
  readonly groups: readonly Usergroup[];
  readonly me: ExternalId | null;
  readonly people: readonly Member[];
  readonly picked: readonly Member[];
}

export const pickerItems = (
  query: string,
  { channels, groups, me, people, picked }: PickerSources
): readonly PickerItem[] => {
  if (query.trim() === "") {
    return [];
  }
  const taken = new Set(picked.map((member) => member.externalId));
  const available = people.filter(
    (member) =>
      isPerson(member) &&
      member.externalId !== me &&
      !taken.has(member.externalId)
  );
  const byId = new Map(available.map((member) => [member.externalId, member]));
  const personItems = available
    .filter((member) =>
      includesText(query, member.name, member.displayName, member.email)
    )
    .slice(0, SECTION_LIMIT)
    .map((member): PickerItem => ({ kind: "person", member }));
  const channelItems = channels
    .filter(
      (conversation) =>
        (conversation.kind === "channel" || conversation.kind === "private") &&
        !conversation.archived &&
        includesText(query, conversation.name)
    )
    .slice(0, SECTION_LIMIT)
    .map((conversation): PickerItem => ({ kind: "channel", conversation }));
  const groupItems = groups
    .filter((group) => includesText(query, group.name, group.handle))
    .map(
      (group): PickerItem => ({
        kind: "group",
        group,
        adds: group.memberIds.flatMap((id) => {
          const member = byId.get(id);
          return member === undefined ? [] : [member];
        }),
      })
    )
    .filter((item) => item.kind === "group" && item.adds.length > 0)
    .slice(0, SECTION_LIMIT);
  return [...personItems, ...channelItems, ...groupItems];
};

export const withRecipients = (
  picked: readonly Member[],
  added: readonly Member[]
): readonly Member[] => {
  const seen = new Set(picked.map((member) => member.externalId));
  const fresh = added.filter((member) => !seen.has(member.externalId));
  return [...picked, ...fresh].slice(0, MAX_RECIPIENTS);
};

export const firstNames = (members: readonly Member[]) =>
  members
    .map((member) => (member.displayName ?? member.name).split(" ")[0] ?? "")
    .join(", ");
