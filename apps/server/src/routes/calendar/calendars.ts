import { CalendarReads } from "@avazal/calendar/calendar-reads";
import type { CalendarSelection } from "@avazal/schema/calendar-api";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { dependencyUnreachable } from "../mail/send-errors";

export const listCalendars = () =>
  Effect.gen(function* () {
    return yield* (yield* CalendarReads).calendars(yield* CurrentMember);
  }).pipe(Effect.withSpan("CalendarApi.listCalendars"));

interface SelectCall {
  readonly payload: CalendarSelection;
}

export const selectCalendars = ({ payload }: SelectCall) =>
  Effect.gen(function* () {
    return yield* (yield* CalendarReads).select(
      yield* CurrentMember,
      payload.calendarIds
    );
  }).pipe(
    Effect.catchTag("Transient", dependencyUnreachable),
    Effect.withSpan("CalendarApi.selectCalendars")
  );
