import type { ExternalId } from "@avazal/schema/chat-ids";
import type { HuddleEntry } from "@avazal/schema/chat-surfaces";
import { type Members, memberName } from "@/chat/chat-directory";
import { agoLabel, chatClock } from "@/chat/chat-time";
import { fileDay } from "@/chat/file-kinds";

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

const count = (value: number, one: string, many: string) =>
  `${value} ${value === 1 ? one : many}`;

const joined = (names: readonly string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export const participantsLine = (
  memberIds: readonly ExternalId[],
  me: ExternalId | null,
  members: Members
) => {
  const others = memberIds
    .filter((memberId) => memberId !== me)
    .map((memberId) => memberName(members, memberId));
  return joined(
    me !== null && memberIds.includes(me) ? [...others, "you"] : others
  );
};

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

export const liveLine = (entry: HuddleEntry, now: Date) =>
  [
    count(entry.memberIds.length, "person", "people"),
    `started ${agoLabel(entry.startedAt, now)}`,
    entry.replyCount === 0
      ? null
      : `${count(entry.replyCount, "message", "messages")} in the huddle thread`,
  ]
    .filter(Boolean)
    .join(" · ");

export const huddleDay = (at: Date, now: Date) => {
  const day = fileDay(at, now);
  return day === "Today" ? `Today ${chatClock(at)}` : day;
};
