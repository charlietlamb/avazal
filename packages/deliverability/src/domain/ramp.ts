import type { RampIncrease, RampProgress } from "@avazal/schema/deliverability";
import {
  addDays,
  type LocalDate,
  localDateTime,
  weekday,
  zonedInstant,
} from "@avazal/schema/zoned-time";

export interface RampSettings {
  readonly minGapMinutes: number | undefined;
  readonly startPerDay: number;
  readonly weeklyGrowth: number;
  readonly weeks: number;
  readonly workdayEndHour: number;
  readonly workdayStartHour: number;
  readonly workingDays: readonly number[];
}

export interface RampHistory {
  readonly lastIncidentAt: Date | undefined;
  readonly newContactSends: readonly Date[];
  readonly rampStart: Date;
  readonly settings: RampSettings;
  readonly timeZone: string;
}

export interface RampPlan {
  readonly budgetToday: number;
  readonly nextFree: Date;
  readonly slot: Date | undefined;
  readonly usedToday: number;
  readonly week: number;
  readonly weeks: number;
}

const DAY_MS = 86_400_000;
const HOLD_DAYS = 7;
const MAX_STEPS = 500;

const civilDays = (date: LocalDate) =>
  Math.floor(Date.UTC(date.year, date.month - 1, date.day) / DAY_MS);

const sameDay = (left: LocalDate, right: LocalDate) =>
  left.year === right.year &&
  left.month === right.month &&
  left.day === right.day;

const dateOf = (at: Date, timeZone: string): LocalDate => {
  const { year, month, day } = localDateTime(at, timeZone);
  return { year, month, day };
};

const at = (date: LocalDate, hour: number, timeZone: string) =>
  zonedInstant({ ...date, hour, minute: 0 }, timeZone);

export const weekOf = (history: RampHistory, date: LocalDate) =>
  Math.floor(
    (civilDays(date) - civilDays(dateOf(history.rampStart, history.timeZone))) /
      7
  );

const budgetForWeek = (settings: RampSettings, week: number) =>
  Math.round(settings.startPerDay * settings.weeklyGrowth ** Math.max(week, 0));

const heldWeek = (history: RampHistory, date: LocalDate) => {
  const week = weekOf(history, date);
  if (history.lastIncidentAt === undefined) {
    return week;
  }
  const incident = dateOf(history.lastIncidentAt, history.timeZone);
  const since = civilDays(date) - civilDays(incident);
  return since >= 0 && since < HOLD_DAYS
    ? Math.min(week, weekOf(history, incident))
    : week;
};

export const budgetOn = (history: RampHistory, date: LocalDate) =>
  budgetForWeek(history.settings, heldWeek(history, date));

const isWorkingDay = (settings: RampSettings, date: LocalDate) =>
  settings.workingDays.includes(weekday(date));

const sendsOn = (history: RampHistory, date: LocalDate) =>
  history.newContactSends.filter((send) =>
    sameDay(dateOf(send, history.timeZone), date)
  );

const nextOpening = (history: RampHistory, from: Date): Date => {
  const { settings, timeZone } = history;
  let date = dateOf(from, timeZone);
  let earliest = from;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const opens = at(date, settings.workdayStartHour, timeZone);
    const closes = at(date, settings.workdayEndHour, timeZone);
    if (isWorkingDay(settings, date) && earliest < closes) {
      return earliest > opens ? earliest : opens;
    }
    date = addDays(date, 1);
    earliest = at(date, settings.workdayStartHour, timeZone);
  }
  return earliest;
};

const spacingMs = (settings: RampSettings, budget: number) =>
  settings.minGapMinutes === undefined
    ? ((settings.workdayEndHour - settings.workdayStartHour) * 3_600_000) /
      Math.max(budget, 1)
    : settings.minGapMinutes * 60_000;

const freeAfter = (history: RampHistory, now: Date) => {
  const { settings, timeZone } = history;
  let candidate = nextOpening(history, now);
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const date = dateOf(candidate, timeZone);
    const budget = budgetOn(history, date);
    const sends = sendsOn(history, date);
    if (sends.length >= budget) {
      candidate = nextOpening(
        history,
        at(addDays(date, 1), settings.workdayStartHour, timeZone)
      );
      continue;
    }
    const gap = spacingMs(settings, budget);
    const crowded = sends
      .filter((send) => Math.abs(send.getTime() - candidate.getTime()) < gap)
      .map((send) => send.getTime() + gap);
    if (crowded.length > 0) {
      candidate = nextOpening(history, new Date(Math.max(...crowded)));
      continue;
    }
    return candidate;
  }
  return candidate;
};

export const rampDone = (history: RampHistory, now: Date) =>
  weekOf(history, dateOf(now, history.timeZone)) >= history.settings.weeks;

export const rampPlan = (history: RampHistory, now: Date): RampPlan => {
  const { settings, timeZone } = history;
  const today = dateOf(now, timeZone);
  const budgetToday = budgetOn(history, today);
  const usedToday = sendsOn(history, today).length;
  const nextFree =
    usedToday < budgetToday
      ? now
      : freeAfter(
          history,
          at(addDays(today, 1), settings.workdayStartHour, timeZone)
        );
  return {
    week: Math.min(weekOf(history, today), settings.weeks - 1) + 1,
    weeks: settings.weeks,
    budgetToday,
    usedToday,
    nextFree,
    slot: nextFree.getTime() > now.getTime() ? nextFree : undefined,
  };
};

export const rampSlot = (history: RampHistory, now: Date): Date | undefined =>
  rampDone(history, now) ? undefined : rampPlan(history, now).slot;

const increaseAfter = (
  history: RampHistory,
  today: LocalDate,
  end: LocalDate,
  limit: number
): RampIncrease | undefined => {
  const { settings, timeZone } = history;
  const date = Array.from(
    { length: civilDays(end) - civilDays(today) - 1 },
    (_, index) => addDays(today, index + 1)
  ).find((candidate) => budgetOn(history, candidate) > limit);
  return date === undefined
    ? undefined
    : {
        on: at(date, settings.workdayStartHour, timeZone),
        perDay: budgetOn(history, date),
      };
};

export const rampProgress = (
  history: RampHistory,
  now: Date,
  mailbox: string
): RampProgress | undefined => {
  if (rampDone(history, now)) {
    return;
  }
  const { settings, timeZone } = history;
  const today = dateOf(now, timeZone);
  const end = addDays(dateOf(history.rampStart, timeZone), settings.weeks * 7);
  const plan = rampPlan(history, now);
  const nextIncrease = increaseAfter(history, today, end, plan.budgetToday);
  return {
    mailbox,
    week: plan.week,
    weeks: plan.weeks,
    sentToday: plan.usedToday,
    limitToday: plan.budgetToday,
    held: plan.budgetToday < budgetForWeek(settings, weekOf(history, today)),
    ...(nextIncrease === undefined ? {} : { nextIncrease }),
    endsOn: at(end, settings.workdayStartHour, timeZone),
  };
};
