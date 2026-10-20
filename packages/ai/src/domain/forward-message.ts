const FORWARD_PREFIX = /^(fwd?|fw):/i;

export interface ForwardSource {
  readonly cc: string;
  readonly from: string;
  readonly sentAt: Date;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export const forwardSubject = (subject: string) => {
  const trimmed = subject.trim();
  return FORWARD_PREFIX.test(trimmed) ? trimmed : `Fwd: ${trimmed}`;
};

const formatterIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  });

const partsIn = (sentAt: Date, timeZone: string) => {
  try {
    return formatterIn(timeZone).formatToParts(sentAt);
  } catch {
    return formatterIn("UTC").formatToParts(sentAt);
  }
};

const sentLine = (sentAt: Date, timeZone: string) => {
  const parts = partsIn(sentAt, timeZone);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("month")} ${part("day")}, ${part("year")} at ${part("hour")}:${part("minute")} ${part("dayPeriod")}`;
};

export const forwardBody = (source: ForwardSource, timeZone: string) =>
  [
    "",
    "",
    "---------- Forwarded message ---------",
    `From: ${source.from}`,
    `Date: ${sentLine(source.sentAt, timeZone)}`,
    `Subject: ${source.subject}`,
    `To: ${source.to}`,
    ...(source.cc.trim() === "" ? [] : [`Cc: ${source.cc}`]),
    "",
    source.text.trimEnd(),
  ].join("\n");
