import type { CalendarView } from "@avazal/schema/calendar/api";
import { createContext } from "react";

export type EventColors = ReadonlyMap<string, string>;

export const EventColorsContext = createContext<EventColors>(new Map());

export const eventColors = (calendars: readonly CalendarView[]): EventColors =>
  new Map(
    calendars.flatMap(({ color, id }) => (color === null ? [] : [[id, color]]))
  );
