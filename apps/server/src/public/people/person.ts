import type { Member, Presence, Usergroup } from "@avazal/schema/chat/chat";
import type {
  ContactDetail,
  ContactSummary,
} from "@avazal/schema/contacts/contacts";
import { memberId } from "@avazal/schema/public/ids";
import type {
  PublicPerson,
  PublicUserGroup,
} from "@avazal/schema/public/people";
import { slackMemberUrl } from "@avazal/schema/refs/parsers/slack";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";

export type Teams = ReadonlyMap<string, string>;

export const teamsOf = (api: InternalClient) =>
  Effect.map(
    api.chatWorkspaces.list(),
    (connections): Teams =>
      new Map(
        connections.map(({ workspace }) => [workspace.id, workspace.externalId])
      )
  );

export const slackPerson = (
  teams: Teams,
  member: Member,
  presence?: Presence | null
): PublicPerson => {
  const team = teams.get(member.workspaceId);
  return {
    id: memberId(member.workspaceId, member.externalId),
    url: team === undefined ? null : slackMemberUrl(team, member.externalId),
    source: "slack",
    name: member.name,
    email: member.email,
    title: member.title,
    photoUrl: member.avatarUrl,
    account: member.workspaceId,
    provider: {
      _tag: "slack",
      displayName: member.displayName,
      timeZone: member.timeZone,
      pronouns: member.pronouns,
      status: member.status,
      ...(presence === undefined ? {} : { presence: presence?.state ?? null }),
      admin: member.admin,
      guest: member.guest,
      bot: member.kind !== "person",
    },
  };
};

export const userGroup = (
  workspaceId: Member["workspaceId"],
  group: Usergroup
): PublicUserGroup => ({
  id: memberId(workspaceId, group.externalId),
  url: null,
  source: "slack",
  name: group.name,
  handle: group.handle,
  description: group.description,
  account: workspaceId,
  members: group.memberIds.map((member) => memberId(workspaceId, member)),
});

export const contactPerson = (
  contact: ContactSummary | ContactDetail
): PublicPerson => ({
  id: contact.id,
  url: null,
  source: "contacts",
  name: contact.name,
  email: contact.email,
  title: contact.title,
  photoUrl: contact.photoUrl,
  account: null,
  provider: {
    _tag: "contacts",
    company: contact.company,
    strength: contact.strength,
    pinned: contact.pinned,
    lastInteractionAt: contact.lastInteractionAt,
    ...("emails" in contact
      ? {
          emails: contact.emails,
          typicalReplyHours: contact.typicalReplyHours,
          lastEmailedAt: contact.lastEmailedAt,
          lastMetAt: contact.lastMetAt,
          nextMeetingAt: contact.nextMeetingAt,
          threads: contact.threads,
          meetings: contact.meetings,
        }
      : {}),
  },
});
