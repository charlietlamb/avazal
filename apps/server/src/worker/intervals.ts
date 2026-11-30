import { Duration } from "effect";

export const INTERVALS = {
  documentRecovery: Duration.seconds(2),
  documentRefresh: Duration.seconds(30),
  documentRevisionSweep: Duration.hours(1),
  gmailPullRetry: Duration.seconds(5),
  keySweep: Duration.days(1),
  accessPrune: Duration.days(1),
  calendarWindow: Duration.days(1),
  watchRenewal: Duration.days(1),
  chatSweep: Duration.minutes(5),
  triggerTick: Duration.minutes(1),
  databaseQuiet: Duration.seconds(15),
  idleSweepFloor: Duration.hours(1),
} as const;
