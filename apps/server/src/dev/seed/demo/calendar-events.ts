import type { CalendarEvent } from "@avazal/calendar/domain/calendar-event";
import { charlie, external, team } from "@avazal/fixtures/story";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import {
  addDays,
  type LocalDate,
  localDateKey,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";
import type { Person } from "../seed-case";

export const TIME_ZONE = "Europe/London";
export const PRIMARY_CALENDAR = charlie.email;
export const TEAM_CALENDAR = "brindle-team@group.calendar.google.com";

type Response = Attendee["responseStatus"];

export interface Slot {
  readonly calendar: string;
  readonly event: CalendarEvent;
}

interface Meeting {
  readonly availability?: "busy" | "free";
  readonly calendar?: string;
  readonly description?: string;
  readonly guests?: readonly (readonly [Person, Response?])[];
  readonly key: string;
  readonly kind?: CalendarEvent["kind"];
  readonly link?: string;
  readonly minutes: number;
  readonly recurring?: string;
  readonly start: string;
  readonly title: string;
}

const attendee = (
  who: Person,
  responseStatus: Response,
  organizer: boolean
): Attendee => ({
  email: who.email,
  name: who.name,
  responseStatus,
  self: who.email === charlie.email,
  organizer,
});

const clock = (date: LocalDate, hhmm: string) => {
  const [hour = 0, minute = 0] = hhmm.split(":").map(Number);
  return zonedInstant({ ...date, hour, minute }, TIME_ZONE);
};

const timed = (date: LocalDate, meeting: Meeting): Slot => {
  const start = clock(date, meeting.start);
  const guests = meeting.guests ?? [];
  const organizer = guests[0]?.[0] ?? charlie;
  const attendees = [
    attendee(charlie, "accepted", organizer.email === charlie.email),
    ...guests.map(([who, status]) =>
      attendee(who, status ?? "accepted", who.email === organizer.email)
    ),
  ].filter(
    (entry, index, all) =>
      all.findIndex((other) => other.email === entry.email) === index
  );
  return {
    calendar: meeting.calendar ?? PRIMARY_CALENDAR,
    event: {
      googleId: `demo-${meeting.key}-${localDateKey(date)}`,
      etag: null,
      status: "confirmed",
      title: meeting.title,
      description: meeting.description ?? null,
      time: {
        _tag: "Timed",
        start,
        end: new Date(start.getTime() + meeting.minutes * 60_000),
        timeZone: TIME_ZONE,
      },
      kind: meeting.kind ?? "default",
      availability: meeting.availability ?? "busy",
      organizer: organizer.email,
      private: false,
      recurringEventId: meeting.recurring ?? null,
      meetingLink: meeting.link ?? null,
      remoteUpdatedAt: null,
      attendees: guests.length === 0 ? [] : attendees,
    },
  };
};

const allDay = (
  key: string,
  title: string,
  calendar: string,
  start: LocalDate,
  days: number,
  kind: CalendarEvent["kind"]
): Slot => ({
  calendar,
  event: {
    googleId: `demo-${key}-${localDateKey(start)}`,
    etag: null,
    status: "confirmed",
    title,
    description: null,
    time: {
      _tag: "AllDay",
      startDate: localDateKey(start) as never,
      endDate: localDateKey(addDays(start, days)) as never,
    },
    kind,
    availability: "free",
    organizer: null,
    private: false,
    recurringEventId: null,
    meetingLink: null,
    remoteUpdatedAt: null,
    attendees: [],
  },
});

const STANDUP: Meeting = {
  key: "standup",
  title: "Daily standup",
  start: "09:30",
  minutes: 15,
  calendar: TEAM_CALENDAR,
  recurring: "demo-standup",
  link: "https://meet.google.com/brn-dles-tup",
  guests: [
    [team.tom],
    [team.daniel],
    [team.maya],
    [team.priya],
    [team.sarah, "tentative"],
  ],
};

const LUNCH: Meeting = {
  key: "lunch",
  title: "Lunch",
  start: "12:30",
  minutes: 60,
  availability: "free",
  recurring: "demo-lunch",
};

const RETRO: Meeting = {
  key: "retro",
  title: "Team retro",
  start: "16:00",
  minutes: 45,
  calendar: TEAM_CALENDAR,
  recurring: "demo-retro",
  link: "https://meet.google.com/brn-dler-etr",
  guests: [[team.tom], [team.daniel], [team.maya], [team.priya], [team.sarah]],
};

const TOM_ONE_ON_ONE: Meeting = {
  key: "tom-1on1",
  title: "1:1 with Tom",
  start: "16:30",
  minutes: 30,
  recurring: "demo-tom-1on1",
  link: "https://meet.google.com/tom-1on-1xx",
  guests: [[team.tom]],
};

const focus = (key: string, title: string, start: string): Meeting => ({
  key,
  title,
  start,
  minutes: 120,
  kind: "focusTime",
});

const BY_WORKDAY: Readonly<Record<number, readonly Meeting[]>> = {
  [-5]: [
    {
      key: "sprint",
      title: "Sprint planning",
      start: "10:00",
      minutes: 60,
      calendar: TEAM_CALENDAR,
      link: "https://meet.google.com/spr-intp-lan",
      guests: [[team.tom], [team.daniel], [team.maya], [team.priya]],
      description: "Scope the credit balance work for the Northwind pilot.",
    },
  ],
  [-4]: [focus("focus-credits", "Focus: credit billing model", "14:00")],
  [-3]: [
    {
      key: "harbor-renewal",
      title: "Harbor renewal call",
      start: "11:00",
      minutes: 45,
      link: "https://meet.google.com/har-borr-enw",
      guests: [[external.nina], [team.sarah]],
      description: "Two-year renewal terms and the new usage tiers.",
    },
  ],
  [-2]: [
    {
      key: "design-crit",
      title: "Invoice layout design crit",
      start: "11:00",
      minutes: 60,
      link: "https://meet.google.com/inv-cele-yes",
      guests: [[team.maya], [team.priya], [team.daniel, "tentative"]],
    },
    focus("focus-update", "Focus: investor update draft", "15:00"),
  ],
  [-1]: [
    {
      key: "paylark-sync",
      title: "Paylark partner sync",
      start: "14:00",
      minutes: 30,
      link: "https://meet.google.com/pay-lark-snc",
      guests: [[external.lena]],
      description: "Connect payouts roadmap and referral program.",
    },
  ],
  0: [
    {
      key: "interview-rosa",
      title: "Interview: Rosa Lindqvist (Staff engineer)",
      start: "11:00",
      minutes: 60,
      link: "https://meet.google.com/ros-alin-dqv",
      guests: [[team.tom], [external.rosa]],
      description: "System design round. Scorecard in the hiring tracker.",
    },
    {
      key: "northwind-review",
      title: "Northwind dashboard beta review",
      start: "14:00",
      minutes: 60,
      link: "https://meet.google.com/nor-thwi-ndr",
      guests: [
        [external.ana],
        [external.olive],
        [team.maya],
        [team.priya, "tentative"],
      ],
      description:
        "Walk Northwind through the credit balance dashboard and collect beta feedback.",
    },
    TOM_ONE_ON_ONE,
  ],
  1: [
    {
      key: "design-sync",
      title: "Design sync with Maya",
      start: "11:00",
      minutes: 30,
      guests: [[team.maya]],
    },
    {
      key: "acme-overage",
      title: "Acme overage pricing call",
      start: "15:00",
      minutes: 30,
      link: "https://meet.google.com/acm-eove-rag",
      guests: [[external.ben], [team.sarah]],
      description: "Ben wants to cap overages. Bring the usage tier proposal.",
    },
  ],
  2: [
    {
      key: "harbor-kickoff",
      title: "Harbor onboarding kickoff",
      start: "10:30",
      minutes: 45,
      link: "https://meet.google.com/har-bork-ick",
      guests: [[external.nina], [team.sarah], [team.daniel]],
    },
    focus("focus-dashboard", "Focus: pilot dashboard", "15:00"),
  ],
  3: [
    {
      key: "board-prep",
      title: "Board meeting prep",
      start: "14:00",
      minutes: 90,
      guests: [[team.tom], [team.sarah]],
      description: "Metrics, runway and the Northwind pilot story.",
    },
  ],
  4: [TOM_ONE_ON_ONE],
  6: [
    {
      key: "board",
      title: "Board meeting: Cedar Ventures",
      start: "15:00",
      minutes: 90,
      link: "https://meet.google.com/ced-arve-ntu",
      guests: [[external.james], [team.tom]],
      description: "Quarterly board update. Deck lives in the shared drive.",
    },
  ],
  7: [
    {
      key: "interview-debrief",
      title: "Rosa Lindqvist debrief",
      start: "11:30",
      minutes: 30,
      guests: [[team.tom], [team.maya]],
    },
    focus("focus-roadmap", "Focus: roadmap", "14:00"),
  ],
};

const WINDOW_DAYS = 22;
const DAYS_BEFORE_TODAY = 7;
const SATURDAY = 6;
const SUNDAY = 0;
const FRIDAY = 5;

export const demoSlots = (now: Date): readonly Slot[] => {
  const today = localDateTime(now, TIME_ZONE);
  const workdays = Array.from({ length: WINDOW_DAYS }, (_, index) =>
    addDays(today, index - DAYS_BEFORE_TODAY)
  ).filter(
    (day) =>
      localDateKey(day) === localDateKey(today) ||
      ![SUNDAY, SATURDAY].includes(weekday(day))
  );
  const indexOfToday = workdays.findIndex(
    (day) => localDateKey(day) >= localDateKey(today)
  );
  return [
    ...workdays.flatMap((day, index) => {
      const meetings = [
        STANDUP,
        LUNCH,
        ...(BY_WORKDAY[index - indexOfToday] ?? []),
        ...(weekday(day) === FRIDAY ? [RETRO] : []),
      ];
      return meetings.map((meeting) => timed(day, meeting));
    }),
    allDay(
      "maya-ooo",
      "Maya OOO",
      TEAM_CALENDAR,
      workdays[indexOfToday + 8] ?? today,
      2,
      "outOfOffice"
    ),
    allDay(
      "lisbon",
      "Team offsite: Lisbon",
      TEAM_CALENDAR,
      addDays(today, 13),
      1,
      "default"
    ),
  ];
};
