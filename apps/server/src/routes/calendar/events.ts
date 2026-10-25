import { CalendarReads } from "@avazal/calendar/calendar-reads";
import type { CalendarRange } from "@avazal/schema/calendar-api";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";

interface ListCall {
  readonly urlParams: CalendarRange;
}

export const listCalendarEvents = ({ urlParams }: ListCall) =>
  Effect.gen(function* () {
    return yield* (yield* CalendarReads).events(
      yield* CurrentMember,
      urlParams
    );
  }).pipe(Effect.withSpan("CalendarApi.listEvents"));
