import { Option, Schema } from "effect";
import { optional, readBody } from "../http/json-body";
import { type CalendarState, invalidBody } from "./calendar-state";
import { type Occurrence, occurrences, startMillis } from "./recurrence";

export const overlaps = (occurrence: Occurrence, from: number, to: number) =>
  startMillis(occurrence.end) > from && startMillis(occurrence.start) < to;

export const byStart = (left: Occurrence, right: Occurrence) =>
  startMillis(left.start) - startMillis(right.start);

const busyRanges = (
  state: CalendarState,
  calendarId: string,
  from: number,
  to: number
) => {
  const ranges = [...state.events.values()]
    .filter(
      (event) =>
        event.calendarId === calendarId &&
        event.status === "confirmed" &&
        event.transparency !== "transparent"
    )
    .flatMap((event) => occurrences(event, true, to))
    .filter((occurrence) => overlaps(occurrence, from, to))
    .map((occurrence) => [
      Math.max(from, startMillis(occurrence.start)),
      Math.min(to, startMillis(occurrence.end)),
    ])
    .sort(([left = 0], [right = 0]) => left - right);
  const merged: number[][] = [];
  for (const [start = 0, end = 0] of ranges) {
    const last = merged.at(-1);
    if (last && start <= (last[1] ?? 0)) {
      last[1] = Math.max(last[1] ?? 0, end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged.map(([start = 0, end = 0]) => ({
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  }));
};

const FreeBusyBody = Schema.Struct({
  timeMin: Schema.String,
  timeMax: Schema.String,
  items: optional(Schema.Array(Schema.Struct({ id: Schema.String }))),
});

export const freeBusy = async (state: CalendarState, request: Request) => {
  const decoded = await readBody(FreeBusyBody, request);
  if (Option.isNone(decoded)) {
    return invalidBody();
  }
  const body = decoded.value;
  const from = Date.parse(body.timeMin);
  const to = Date.parse(body.timeMax);
  return Response.json({
    kind: "calendar#freeBusy",
    timeMin: new Date(from).toISOString(),
    timeMax: new Date(to).toISOString(),
    calendars: Object.fromEntries(
      (body.items ?? []).map(({ id }) => [
        id,
        state.calendars.has(id)
          ? { busy: busyRanges(state, id, from, to) }
          : { errors: [{ domain: "global", reason: "notFound" }], busy: [] },
      ])
    ),
  });
};
