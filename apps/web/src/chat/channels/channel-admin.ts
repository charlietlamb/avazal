import { ChannelName } from "@avazal/schema/chat/api/channels";
import type {
  ConversationDetail,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { ChatOrg, Conversation, Member } from "@avazal/schema/chat/chat";
import { matchesWords } from "@avazal/schema/match";
import { fullDate } from "@avazal/ui/lib/time/time-label";
import { Schema } from "effect";

export const CHANNEL_NAME_MAX = 80;
export const CHANNEL_TEXT_MAX = 250;

const WHITESPACE = /\s+/g;
const DISALLOWED = /[^a-z0-9_-]/g;
const LEADING_PUNCTUATION = /^[_-]+/;

export const channelNameDraft = (input: string) =>
  input
    .toLowerCase()
    .replace(WHITESPACE, "-")
    .replace(DISALLOWED, "")
    .replace(LEADING_PUNCTUATION, "")
    .slice(0, CHANNEL_NAME_MAX);

export const isChannelName = Schema.is(ChannelName);

export const conversationUrl = (
  location: { readonly origin: string; readonly pathname: string },
  conversation: Pick<Conversation, "id" | "workspaceId">
) =>
  `${location.origin}${location.pathname}?${new URLSearchParams({
    workspace: conversation.workspaceId,
    conversation: conversation.id,
  })}`;

export const postingLines = (
  conversation: Pick<Conversation, "postingRestricted" | "threadsRestricted">
): readonly string[] => {
  if (conversation.postingRestricted && conversation.threadsRestricted) {
    return ["Only some people can post or reply in threads"];
  }
  if (conversation.postingRestricted) {
    return ["Only some people can post", "Everyone can reply in threads"];
  }
  if (conversation.threadsRestricted) {
    return ["Everyone can post", "Only some people can reply in threads"];
  }
  return ["Everyone can post and reply in threads"];
};

export const createdLine = (
  detail: Pick<ConversationDetail, "createdAt" | "createdBy"> | null
) => {
  const by = detail?.createdBy?.name ?? null;
  const at = detail?.createdAt ? fullDate(detail.createdAt) : null;
  if (by !== null && at !== null) {
    return `${by} on ${at}`;
  }
  return by ?? at;
};

export type Orgs = ReadonlyMap<string, ChatOrg>;

export const orgsById = (orgs: readonly ChatOrg[]): Orgs =>
  new Map(orgs.map((org) => [org.externalId, org] as const));

export const externalOrg = (
  member: Pick<Member, "orgExternalId"> | undefined,
  orgs: Orgs
): ChatOrg | null => {
  if (member === undefined || member.orgExternalId === null) {
    return null;
  }
  const org = orgs.get(member.orgExternalId);
  return org === undefined || org.isHome ? null : org;
};

export const externalOrgsOf = (
  members: readonly (Member | undefined)[],
  orgs: Orgs
): readonly ChatOrg[] => [
  ...new Map(
    members.flatMap((member) => {
      const org = externalOrg(member, orgs);
      return org === null ? [] : [[org.externalId, org] as const];
    })
  ).values(),
];

export const rowExternalOrgs = (
  row: Pick<SidebarRow, "groupMemberIds"> & {
    readonly conversation: Pick<Conversation, "dmMemberId">;
  },
  members: ReadonlyMap<string, Member>,
  orgs: Orgs
): readonly ChatOrg[] =>
  externalOrgsOf(
    [row.conversation.dmMemberId, ...(row.groupMemberIds ?? [])].map((id) =>
      id === null ? undefined : members.get(id)
    ),
    orgs
  );

export const channelExternalOrgs = (
  row: Pick<SidebarRow, "externalOrgIds">,
  orgs: Orgs
): readonly ChatOrg[] =>
  (row.externalOrgIds ?? []).flatMap((orgExternalId) => {
    const org = externalOrg({ orgExternalId }, orgs);
    return org === null ? [] : [org];
  });

export interface MemberGroup {
  readonly label: string | null;
  readonly members: readonly Member[];
}

export const memberGroups = (
  members: readonly Member[],
  orgs: Orgs
): readonly MemberGroup[] => {
  const external = externalOrgsOf(members, orgs);
  if (external.length === 0) {
    return [{ label: null, members }];
  }
  const home = members.filter((member) => externalOrg(member, orgs) === null);
  const homeName = [...orgs.values()].find((org) => org.isHome)?.name ?? null;
  return [
    { label: homeName, members: home },
    ...external.map((org) => ({
      label: org.name,
      members: members.filter(
        (member) => externalOrg(member, orgs)?.externalId === org.externalId
      ),
    })),
  ]
    .filter((group) => group.members.length > 0)
    .map((group) => ({
      label:
        group.label === null
          ? null
          : `${group.label} · ${group.members.length}`,
      members: group.members,
    }));
};

export const matchesMember = (member: Member, query: string) =>
  matchesWords(
    query,
    member.name,
    member.displayName,
    member.title,
    member.email
  );

export const isInvitable = (member: Member) =>
  member.kind === "person" && !member.deleted;
