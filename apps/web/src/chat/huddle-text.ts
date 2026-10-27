import type { ExternalId } from "@avazal/schema/chat-ids";
import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import { clock12 } from "@avazal/ui/lib/time-label";
import { firstName, type Members, memberName } from "@/chat/chat-directory";
import { fileDay } from "@/chat/file-kinds";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

const count = (value: number, one: string, many: string) =>
  `${value} ${value === 1 ? one : many}`;

const joined = (names: readonly string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const withYou = (
  memberIds: readonly ExternalId[],
  me: ExternalId | null,
  nameOf: (memberId: ExternalId) => string
) => {
  const others = memberIds
    .filter((memberId) => memberId !== me)
    .map((memberId) => nameOf(memberId));
  return joined(
    me !== null && memberIds.includes(me) ? [...others, "you"] : others
  );
};

export const participantsLine = (
  memberIds: readonly ExternalId[],
  me: ExternalId | null,
  members: Members
) => withYou(memberIds, me, (memberId) => memberName(members, memberId));

export const durationLabel = (startedAt: Date, endedAt: Date) => {
  const minutes = Math.max(
    1,
    Math.round((endedAt.getTime() - startedAt.getTime()) / MINUTE_MS)
  );
  if (minutes < HOUR_MINUTES) {
    return `${minutes} min`;
  }
  const rest = minutes % HOUR_MINUTES;
  const hours = `${Math.floor(minutes / HOUR_MINUTES)} h`;
  return rest === 0 ? hours : `${hours} ${rest} min`;
};

export const liveLine = (
  entry: HuddleEntry,
  me: ExternalId | null,
  members: Members
) =>
  [
    withYou(entry.memberIds, me, (memberId) => firstName(members, memberId)),
    entry.replyCount === 0
      ? null
      : `${count(entry.replyCount, "message", "messages")} in thread`,
  ]
    .filter(Boolean)
    .join(" · ");

export const huddleDay = (at: Date, now: Date) => {
  const day = fileDay(at, now);
  return day === "Today" ? `Today ${clock12(at)}` : day;
};
