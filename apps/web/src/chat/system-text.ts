import type { ExternalId } from "@avazal/schema/chat-ids";
import type { MessageAuthor, SystemEvent } from "@avazal/schema/chat-message";
import { firstName, type Members, memberName } from "@/chat/chat-directory";

const MINUTE_MS = 60_000;

const listOf = (names: readonly string[]) => {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

const huddleText = (
  event: Extract<SystemEvent, { _tag: "huddle" }>,
  members: Members
) => {
  const people = listOf(event.memberIds.map((id) => firstName(members, id)));
  if (event.endedAt === null) {
    return `A huddle is happening · ${people}`;
  }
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

export const systemText = (
  event: SystemEvent,
  author: string,
  channel: string | null,
  members: Members,
  fallback: string
) => {
  switch (event._tag) {
    case "joined":
      return channel === null
        ? `${memberName(members, event.memberId)} joined`
        : `${memberName(members, event.memberId)} joined #${channel}`;
    case "left":
      return channel === null
        ? `${memberName(members, event.memberId)} left`
        : `${memberName(members, event.memberId)} left #${channel}`;
    case "renamed":
      return `${author} renamed the channel from #${event.oldName} to #${event.name}`;
    case "topic":
      return `${author} set the topic: ${event.topic}`;
    case "purpose":
      return `${author} set the description: ${event.purpose}`;
    case "pinned":
      return `${author} pinned a message`;
    case "huddle":
      return huddleText(event, members);
    case "unpinned":
      return `${author} unpinned a message`;
    case "archived":
      return `${author} archived the channel`;
    case "unarchived":
      return `${author} unarchived the channel`;
    case "converted":
      return `${author} made the channel ${event.to}`;
    case "posting":
      return `${author} changed who can post`;
    case "tombstone":
      return "This message was deleted.";
    default:
      return fallback;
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

const countOf = (count: number, verb: string) =>
  count === 1 ? `1 ${verb}` : `${count} ${verb}`;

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
      verb: `joined, ${countOf(left.length, "left")}`,
    };
  }
  return {
    subject: peopleOf(names),
    verb: joined.length > 0 ? "joined" : "left",
  };
};
