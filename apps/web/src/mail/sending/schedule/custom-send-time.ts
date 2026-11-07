import { type LocalDate, zonedInstant } from "@avazal/schema/time/zoned-time";

export type CustomSendTime =
  | { readonly kind: "ready"; readonly at: Date }
  | { readonly kind: "invalid"; readonly message: string };

const CLOCK = /^(\d{2}):(\d{2})$/;
const YEAR_MS = 365 * 86_400_000;

export const customSendTime = (
  date: LocalDate,
  time: string,
  now: Date,
  timeZone: string
): CustomSendTime => {
  const clock = CLOCK.exec(time);
  if (clock === null) {
    return { kind: "invalid", message: "Pick a time." };
  }
  const at = zonedInstant(
    { ...date, hour: Number(clock[1]), minute: Number(clock[2]) },
    timeZone
  );
  const ahead = at.getTime() - now.getTime();
  if (ahead <= 0) {
    return { kind: "invalid", message: "Pick a time in the future." };
  }
  if (ahead > YEAR_MS) {
    return { kind: "invalid", message: "Pick a time in the next year." };
  }
  return { kind: "ready", at };
};
