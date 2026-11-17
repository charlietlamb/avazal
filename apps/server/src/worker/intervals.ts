import { Duration } from "effect";

export const INTERVALS = {
  accountDeletion: Duration.hours(1),
  purge: Duration.days(1),
  documentRecovery: Duration.seconds(2),
  documentRefresh: Duration.seconds(30),
  documentRevisionSweep: Duration.hours(1),
  gmailPullRetry: Duration.seconds(5),
  keySweep: Duration.hours(1),
  calendarWindow: Duration.hours(1),
  watchRenewal: Duration.days(1),
  chatSweep: Duration.minutes(5),
} as const;
