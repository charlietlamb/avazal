import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  MessageAuthor,
  SystemEvent,
} from "@avazal/schema/chat/messages/message";
import {
  firstName,
  type Members,
  memberName,
} from "@/chat/directory/chat-directory";

const MINUTE_MS = 60_000;

const listOf = (names: readonly string[]) => {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

const firstNamesOf = (memberIds: readonly ExternalId[], members: Members) =>
  listOf(memberIds.map((id) => firstName(members, id)));

export const liveHuddleText = (
  memberIds: readonly ExternalId[],
  members: Members
) => {
  if (memberIds.length === 0) {
    return "Huddle started.";
  }
  const verb = memberIds.length === 1 ? "is" : "are";
  return `Huddle started. ${firstNamesOf(memberIds, members)} ${verb} in it.`;
};

const huddleText = (
  event: Extract<SystemEvent, { _tag: "huddle" }>,
  members: Members
) => {
  if (event.endedAt === null) {
    return liveHuddleText(event.memberIds, members);
  }
  const people = firstNamesOf(event.memberIds, members);
  const minutes = Math.max(
    1,
    Math.round(
      (event.endedAt.getTime() - event.startedAt.getTime()) / MINUTE_MS
    )
  );
  return `A huddle happened · ${minutes} min · ${people}`;
};

export const systemSubject = (
  event: SystemEvent,
  author: MessageAuthor
): ExternalId | null => {
  switch (event._tag) {
    case "joined":
    case "left":
      return event.memberId;
    case "renamed":
    case "topic":
    case "purpose":
    case "pinned":
    case "unpinned":
    case "archived":
    case "unarchived":
    case "converted":
    case "posting":
      return author._tag === "Member" ? author.memberId : null;
    default:
      return null;
  }
};

export type SystemPart =
  | { readonly kind: "subject"; readonly text: string }
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "value"; readonly text: string };

const subject = (text: string): SystemPart => ({ kind: "subject", text });
const text = (value: string): SystemPart => ({ kind: "text", text: value });
const value = (text: string): SystemPart => ({ kind: "value", text });

const membership = (
  name: string,
  verb: string,
  channel: string | null
): readonly SystemPart[] =>
  channel === null
    ? [subject(name), text(` ${verb}`)]
    : [subject(name), text(` ${verb} `), value(`#${channel}`)];

export const systemParts = (
  event: SystemEvent,
  author: string,
  channel: string | null,
  members: Members,
  fallback: string
): readonly SystemPart[] => {
  switch (event._tag) {
    case "joined":
      return membership(memberName(members, event.memberId), "joined", channel);
    case "left":
      return membership(memberName(members, event.memberId), "left", channel);
    case "renamed":
      return [
        subject(author),
        text(" renamed the channel from "),
        value(`#${event.oldName}`),
        text(" to "),
        value(`#${event.name}`),
      ];
    case "topic":
      return [subject(author), text(" set the topic: "), value(event.topic)];
    case "purpose":
      return [
        subject(author),
        text(" set the description: "),
        value(event.purpose),
      ];
    case "pinned":
      return [subject(author), text(" pinned a message")];
    case "huddle":
      return [text(huddleText(event, members))];
    case "unpinned":
      return [subject(author), text(" unpinned a message")];
    case "archived":
      return [subject(author), text(" archived the channel")];
    case "unarchived":
      return [subject(author), text(" unarchived the channel")];
    case "converted":
      return [subject(author), text(" made the channel "), value(event.to)];
    case "posting":
      return [subject(author), text(" changed who can post")];
    case "tombstone":
      return [text("This message was deleted.")];
    default:
      return [text(fallback)];
  }
};

export interface MembershipChange {
  readonly joined: boolean;
  readonly memberId: ExternalId;
}

export interface MembershipSummary {
  readonly subject: string;
  readonly verb: string;
}

const NAMED = 2;

const peopleOf = (names: readonly string[]) =>
  names.length <= NAMED + 1
    ? listOf(names)
    : `${names.slice(0, NAMED).join(", ")} and ${names.length - NAMED} others`;

export const membershipSummary = (
  changes: readonly MembershipChange[],
  members: Members
): MembershipSummary => {
  const joined = [
    ...new Set(
      changes.filter((change) => change.joined).map((c) => c.memberId)
    ),
  ];
  const left = [
    ...new Set(
      changes.filter((change) => !change.joined).map((c) => c.memberId)
    ),
  ];
  const lead = joined.length > 0 ? joined : left;
  const full = lead.length === 1 && (joined.length === 0 || left.length === 0);
  const names = lead.map((id) =>
    full ? memberName(members, id) : firstName(members, id)
  );
  if (joined.length > 0 && left.length > 0) {
    return {
      subject: peopleOf(names),
      verb: `joined, ${left.length} left`,
    };
  }
  return {
    subject: peopleOf(names),
    verb: joined.length > 0 ? "joined" : "left",
  };
};
