import { Cause, Chunk, HashMap, Logger, Predicate } from "effect";

const SEALED_FIELDS: ReadonlySet<string> = new Set([
  "attendees",
  "body",
  "content",
  "description",
  "displayName",
  "email",
  "from",
  "fromAddress",
  "headers",
  "html",
  "instructions",
  "name",
  "organizer",
  "payload",
  "preferences",
  "recipient",
  "snippet",
  "subject",
  "summary",
  "text",
  "title",
  "to",
  "topic",
]);

const REDACTED = "[redacted]";

const RELATIVE_BASE = "http://relative.invalid";

export const redactAnnotations = (
  annotations: HashMap.HashMap<string, unknown>
): HashMap.HashMap<string, unknown> =>
  HashMap.map(annotations, (value, key) =>
    SEALED_FIELDS.has(key) ? REDACTED : value
  );

export const redactUrl = (url: string): string => {
  if (!URL.canParse(url, RELATIVE_BASE)) {
    return REDACTED;
  }
  const { pathname, searchParams } = new URL(url, RELATIVE_BASE);
  const keys = [...new Set(searchParams.keys())];
  return keys.length === 0
    ? pathname
    : `${pathname}?${keys.map((key) => `${encodeURIComponent(key)}=${REDACTED}`).join("&")}`;
};

const labelError = (error: unknown): string => {
  if (Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag)) {
    return error._tag;
  }
  return error instanceof Error ? error.name : typeof error;
};

export const summarizeCause = (cause: Cause.Cause<unknown>): string => {
  const failures = Chunk.toReadonlyArray(Cause.failures(cause)).map(labelError);
  const defects = Chunk.toReadonlyArray(Cause.defects(cause)).map(
    (defect) => `defect:${labelError(defect)}`
  );
  const labels = [...failures, ...defects];
  if (labels.length > 0) {
    return labels.join(", ");
  }
  return Cause.isInterruptedOnly(cause) ? "interrupted" : "empty";
};

export const redacting = <O>(logger: Logger.Logger<unknown, O>) =>
  Logger.make<unknown, O>((options) =>
    logger.log({
      ...options,
      annotations: redactAnnotations(options.annotations),
    })
  );

export const RedactedLoggerLive = Logger.replace(
  Logger.defaultLogger,
  redacting(Logger.defaultLogger)
);
