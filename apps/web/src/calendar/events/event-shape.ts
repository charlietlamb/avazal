import { HOUR_HEIGHT } from "@/calendar/calendar-scale";

const BLOCK_GAP = 1;
const LINE_FROM = 14;
const SMALL_BELOW = 20;
const STACK_FROM = 38;
const STACK_INSET = 8;
const TIME_LINE = 14;
const TITLE_LINE = 16;

type EventDensity = "bar" | "line" | "stack";

export interface EventShape {
  readonly density: EventDensity;
  readonly small: boolean;
  readonly titleLines: number;
}

const densityOf = (height: number): EventDensity => {
  if (height < LINE_FROM) {
    return "bar";
  }
  return height < STACK_FROM ? "line" : "stack";
};

export const eventShape = (minutes: number): EventShape => {
  const height = (minutes / 60) * HOUR_HEIGHT - BLOCK_GAP;
  return {
    density: densityOf(height),
    small: height < SMALL_BELOW,
    titleLines: Math.max(
      1,
      Math.floor((height - STACK_INSET - TIME_LINE) / TITLE_LINE)
    ),
  };
};
