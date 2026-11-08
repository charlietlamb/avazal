import type { Attendee } from "@avazal/schema/calendar/calendar";
import type { Interaction } from "@avazal/schema/contacts/contacts";
import type { ObservedInteraction } from "./derive-contact";
import { domainOf, normalizeAddress } from "./eligibility";

export interface ThreadMessage {
  readonly at: Date;
  readonly from: string;
  readonly id: string;
  readonly recipients: readonly string[];
  readonly threadId: string;
}

const MINUTE_MS = 60_000;

/* Messages arrive oldest first. A Replied pairs a counterpart's first
   message after the user last wrote to them. */
export const threadInteractions = (
  thread: readonly ThreadMessage[],
  ownerAddresses: readonly string[]
): readonly Interaction[] => {
  const owners = new Set(ownerAddresses.map(normalizeAddress));
  const awaiting = new Map<string, Date>();
  return thread.flatMap((message): Interaction[] => {
    const from = normalizeAddress(message.from);
    const base = {
      at: message.at,
      sourceId: message.id,
      threadId: message.threadId,
    };
    if (owners.has(from)) {
      const recipients = [
        ...new Set(message.recipients.map(normalizeAddress)),
      ].filter((address) => address !== "" && !owners.has(address));
      for (const address of recipients) {
        awaiting.set(address, message.at);
      }
      return recipients.map((address) => ({
        _tag: "EmailSent",
        address,
        ...base,
      }));
    }
    const received: Interaction = {
      _tag: "EmailReceived",
      address: from,
      ...base,
    };
    const askedAt = awaiting.get(from);
    if (askedAt === undefined) {
      return [received];
    }
    awaiting.delete(from);
    const latencyMinutes = Math.max(
      0,
      Math.round((message.at.getTime() - askedAt.getTime()) / MINUTE_MS)
    );
    return [
      received,
      { _tag: "Replied", address: from, latencyMinutes, ...base },
    ];
  });
};

export interface Meeting {
  readonly at: Date;
  readonly attendees: readonly Attendee[];
  readonly id: string;
  readonly organizer: string | null;
  readonly private: boolean;
}

const MAX_ATTENDEES = 20;
const ROOM_DOMAIN = "resource.calendar.google.com";

const accepted = (meeting: Meeting, owners: ReadonlySet<string>) => {
  const self = meeting.attendees.find(
    (attendee) => attendee.self || owners.has(normalizeAddress(attendee.email))
  );
  return self
    ? self.responseStatus === "accepted"
    : owners.has(normalizeAddress(meeting.organizer ?? ""));
};

/* Attendees of meetings the user accepted. Private events, rooms and
   meetings with more than 20 attendees add nothing. */
export const meetingInteractions = (
  meetings: readonly Meeting[],
  ownerAddresses: readonly string[]
): readonly ObservedInteraction[] => {
  const owners = new Set(ownerAddresses.map(normalizeAddress));
  return meetings
    .filter(
      (meeting) =>
        !meeting.private &&
        meeting.attendees.length <= MAX_ATTENDEES &&
        accepted(meeting, owners)
    )
    .flatMap((meeting) =>
      meeting.attendees.flatMap((attendee) => {
        const address = normalizeAddress(attendee.email);
        return attendee.self ||
          owners.has(address) ||
          attendee.responseStatus === "declined" ||
          domainOf(address).endsWith(ROOM_DOMAIN)
          ? []
          : [
              {
                interaction: {
                  _tag: "Met",
                  at: meeting.at,
                  address,
                  sourceId: meeting.id,
                } as const,
                displayName: attendee.name,
                bulk: false,
              },
            ];
      })
    );
};
