import type { Level, ShareRef } from "@/access/share-api";

interface LevelCopy {
  readonly detail: string;
  readonly label: string;
}

const NOUN: Readonly<Record<ShareRef["_tag"], string>> = {
  MailThread: "thread",
  Contact: "contact",
  CalendarEvent: "event",
};

const LEVELS: Readonly<Record<ShareRef["_tag"], readonly Level[]>> = {
  MailThread: ["view", "reply", "manage"],
  Contact: ["view", "manage"],
  CalendarEvent: ["view", "manage"],
};

const SHARED_AS: Readonly<Record<ShareRef["_tag"], string>> = {
  MailThread: "an email thread",
  Contact: "a contact",
  CalendarEvent: "an event",
};

export const nounOf = (ref: ShareRef) => NOUN[ref._tag];

export const sharedAs = (ref: ShareRef) => SHARED_AS[ref._tag];

export const levelsOf = (ref: ShareRef) => LEVELS[ref._tag];

export const levelCopy = (ref: ShareRef, level: Level): LevelCopy => {
  switch (level) {
    case "view":
      return {
        label: "Can view",
        detail:
          ref._tag === "MailThread"
            ? "Read the thread and its files"
            : `See the ${nounOf(ref)}`,
      };
    case "reply":
      return {
        label: "Can reply",
        detail: "Reply from their own mailbox, cc'ing you",
      };
    default:
      return { label: "Can manage", detail: "Also share it with others" };
  }
};
