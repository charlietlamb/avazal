import { HashMap, Logger } from "effect";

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

export const redactAnnotations = (
  annotations: HashMap.HashMap<string, unknown>
): HashMap.HashMap<string, unknown> =>
  HashMap.map(annotations, (value, key) =>
    SEALED_FIELDS.has(key) ? REDACTED : value
  );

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
