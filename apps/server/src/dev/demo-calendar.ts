import {
  changeOf,
  type GoogleEvent,
} from "@avazal/calendar/domain/calendar-event";
import { Calendars } from "@avazal/calendar/repositories/calendars";
import { CalendarEvents } from "@avazal/calendar/repositories/events";
import { Database } from "@avazal/db/client";
import type { DemoEventOf } from "@avazal/schema/dev/demo";
import { makeId } from "@avazal/schema/ids/make-id";
import {
  addDays,
  type LocalDate,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";
import { DateTime, Effect, Option } from "effect";
import { DemoUnavailable } from "./demo-errors";
import { demoMailbox } from "./demo-owner";
import { TEST_OWNER } from "./seed/people";

const SATURDAY = 6;
const SUNDAY = 0;

const workdaysAhead = (from: LocalDate, count: number): LocalDate => {
  let date = from;
  for (let left = count; left > 0; ) {
    date = addDays(date, 1);
    const day = weekday(date);
    if (day !== SATURDAY && day !== SUNDAY) {
      left -= 1;
    }
  }
  return date;
};

const whenOf = (start: Date, end: Date, timeZone: string) => {
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(start);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  return `${day} ${time.format(start)} to ${time.format(end)}`;
};

export const makeDemoCalendar = Effect.gen(function* () {
  const db = yield* Database;
  const calendars = yield* Calendars;
  const events = yield* CalendarEvents;

  const invite = (invite: DemoEventOf<"Invite">) =>
    Effect.gen(function* () {
      const { accountId } = yield* Effect.provideService(
        demoMailbox,
        Database,
        db
      );
      const calendar = yield* calendars.find(accountId, TEST_OWNER.email);
      if (calendar === undefined) {
        return yield* new DemoUnavailable({
          reason: "The demo calendar is missing. Reset the demo.",
        });
      }
      const { timeZone } = calendar;
      const now = yield* DateTime.nowAsDate;
      const today = localDateTime(now, timeZone);
      const [hour = 0, minute = 0] = invite.at.split(":").map(Number);
      const start = zonedInstant(
        { ...workdaysAhead(today, invite.inWorkdays), hour, minute },
        timeZone
      );
      const end = new Date(start.getTime() + invite.minutes * 60_000);
      const id = yield* makeId("cevt");
      const event: GoogleEvent = {
        id,
        status: "confirmed",
        summary: invite.title,
        description: invite.description,
        updated: now.toISOString(),
        start: { dateTime: start.toISOString(), timeZone },
        end: { dateTime: end.toISOString(), timeZone },
        hangoutLink: `https://meet.google.com/${id.slice(-10)}`,
        organizer: { email: invite.from.email },
        attendees: [
          {
            email: invite.from.email,
            displayName: invite.from.name,
            responseStatus: "accepted",
            organizer: true,
          },
          {
            email: TEST_OWNER.email,
            displayName: TEST_OWNER.name,
            responseStatus: "needsAction",
            self: true,
          },
        ],
      };
      yield* events.apply(calendar, {
        changes: [changeOf(event, timeZone)],
        cursor: Option.none(),
        reset: false,
      });
      const when = whenOf(start, end, timeZone);
      return {
        _tag: "Email",
        from: invite.from,
        subject: `Invitation: ${invite.title} @ ${when}`,
        text: `${invite.from.name} has invited you to ${invite.title}.\n\n${when}\nJoin with Google Meet: ${event.hangoutLink}\n\n${invite.description}`,
        labels: ["CATEGORY_UPDATES"],
      } satisfies DemoEventOf<"Email">;
    }).pipe(Effect.withSpan("DemoCalendar.invite"));

  return { invite };
});
