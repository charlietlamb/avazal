import type {
  RampIncrease,
  RampProgress,
} from "@avazal/schema/mail/sending/deliverability";
import {
  addDays,
  type LocalDate,
  localDateTime,
  zonedInstant,
} from "@avazal/schema/time/zoned-time";

export interface RampSettings {
  readonly startPerDay: number;
  readonly weeklyGrowth: number;
  readonly weeks: number;
  readonly workdayStartHour: number;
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
  readonly usedToday: number;
  readonly week: number;
  readonly weeks: number;
}

const DAY_MS = 86_400_000;
const HOLD_DAYS = 7;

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

const weekOf = (history: RampHistory, date: LocalDate) =>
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

const budgetOn = (history: RampHistory, date: LocalDate) =>
  budgetForWeek(history.settings, heldWeek(history, date));

const sendsOn = (history: RampHistory, date: LocalDate) =>
  history.newContactSends.filter((send) =>
    sameDay(dateOf(send, history.timeZone), date)
  );

const rampDone = (history: RampHistory, now: Date) =>
  weekOf(history, dateOf(now, history.timeZone)) >= history.settings.weeks;

export const rampPlan = (history: RampHistory, now: Date): RampPlan => {
  const { settings, timeZone } = history;
  const today = dateOf(now, timeZone);
  return {
    week: Math.min(weekOf(history, today), settings.weeks - 1) + 1,
    weeks: settings.weeks,
    budgetToday: budgetOn(history, today),
    usedToday: sendsOn(history, today).length,
  };
};

export const rampPace = (
  history: RampHistory,
  now: Date
): RampPlan | undefined => {
  if (rampDone(history, now)) {
    return;
  }
  const plan = rampPlan(history, now);
  return plan.usedToday >= plan.budgetToday ? plan : undefined;
};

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
