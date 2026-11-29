import type { Level } from "@avazal/schema/access/level";
import type { ShareableRef } from "@avazal/schema/access/object-ref";

interface LevelCopy {
  readonly detail: string;
  readonly label: string;
}

const NOUN: Readonly<Record<ShareableRef["_tag"], string>> = {
  MailThread: "thread",
  Contact: "contact",
  CalendarEvent: "event",
};

const LEVELS: Readonly<Record<ShareableRef["_tag"], readonly Level[]>> = {
  MailThread: ["view", "reply", "manage"],
  Contact: ["view", "manage"],
  CalendarEvent: ["view", "manage"],
};

const SHARED_AS: Readonly<Record<ShareableRef["_tag"], string>> = {
  MailThread: "an email thread",
  Contact: "a contact",
  CalendarEvent: "an event",
};

export const nounOf = (ref: ShareableRef) => NOUN[ref._tag];

export const sharedAs = (ref: ShareableRef) => SHARED_AS[ref._tag];

export const levelsOf = (ref: ShareableRef) => LEVELS[ref._tag];

export const levelCopy = (ref: ShareableRef, level: Level): LevelCopy => {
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
