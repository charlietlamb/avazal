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
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });

const sentLine = (sentAt: Date, timeZone: string) => {
  try {
    return formatterIn(timeZone).format(sentAt);
  } catch {
    return formatterIn("UTC").format(sentAt);
  }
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
