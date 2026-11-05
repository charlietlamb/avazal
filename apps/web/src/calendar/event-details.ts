import type { Attendee } from "@avazal/schema/calendar";
import type {
  CalendarEventDetail,
  EventResponse,
} from "@avazal/schema/calendar-api";
import { clock24, weekdayDate } from "@avazal/ui/lib/time-label";

const MINUTE = 60_000;
const HOUR_MINUTES = 60;

export const RESPONSES: readonly {
  readonly label: string;
  readonly value: EventResponse;
}[] = [
  { value: "accepted", label: "Going" },
  { value: "tentative", label: "Maybe" },
  { value: "declined", label: "Not going" },
];

export const responseLabel = (status: Attendee["responseStatus"]) =>
  RESPONSES.find(({ value }) => value === status)?.label ?? "RSVP";

export const guestStatusLabel = (status: Attendee["responseStatus"]) =>
  status === "needsAction" ? "Awaiting" : responseLabel(status);

export const selfInvitee = (attendees: readonly Attendee[]) =>
  attendees.find(({ organizer, self }) => self && !organizer);

const duration = (start: Date, end: Date) => {
  const minutes = Math.round((end.getTime() - start.getTime()) / MINUTE);
  const hours = Math.floor(minutes / HOUR_MINUTES);
  const rest = minutes % HOUR_MINUTES;
  if (hours === 0) {
    return `${minutes} min`;
  }
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
};

export const eventWhen = (
  { recurring, time }: Pick<CalendarEventDetail, "recurring" | "time">,
  timeZone: string
) => {
  const parts =
    time._tag === "Timed"
      ? [
          weekdayDate(time.start, timeZone),
          `${clock24(time.start, timeZone)} – ${clock24(time.end, timeZone)}`,
          duration(time.start, time.end),
        ]
      : [
          weekdayDate(new Date(`${time.startDate}T12:00:00Z`), "UTC"),
          "All day",
        ];
  return [...parts, ...(recurring ? ["Repeats"] : [])].join(" · ");
};

export const guestSummary = (attendees: readonly Attendee[]) => {
  const yes = attendees.filter(
    ({ responseStatus }) => responseStatus === "accepted"
  ).length;
  const waiting = attendees.filter(
    ({ responseStatus }) => responseStatus === "needsAction"
  ).length;
  const noun = attendees.length === 1 ? "guest" : "guests";
  const counts = [
    ...(yes > 0 ? [`${yes} yes`] : []),
    ...(waiting > 0 ? [`${waiting} awaiting`] : []),
  ];
  return {
    title: `${attendees.length} ${noun}`,
    detail: counts.join(", "),
  };
};

const BREAK = /<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi;
const TAG = /<[^>]+>/g;
const BLANK_LINES = /\n{3,}/g;
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};
const ENTITY = /&(amp|lt|gt|quot|#39|nbsp);/g;

export const plainNotes = (description: string) =>
  description
    .replace(BREAK, "\n")
    .replace(TAG, "")
    .replace(ENTITY, (entity) => ENTITIES[entity] ?? entity)
    .replace(BLANK_LINES, "\n\n")
    .trim();

export const guestName = ({ email, name }: Attendee) => name ?? email;

const VIDEO_LINK =
  /https:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us\/j|teams\.microsoft\.com\/l\/meetup-join|app\.cal\.com\/video|whereby\.com|around\.co)\/[^\s<>"]+/i;

export const meetingLinkOf = ({
  description,
  meetingLink,
}: Pick<CalendarEventDetail, "description" | "meetingLink">) =>
  meetingLink ?? description?.match(VIDEO_LINK)?.[0] ?? null;

const URL_PART = /(https?:\/\/[^\s<>"]+)/;

export const noteParts = (notes: string) =>
  notes
    .split(URL_PART)
    .filter((part) => part !== "")
    .map((text) => ({ text, link: URL_PART.test(text) }));
