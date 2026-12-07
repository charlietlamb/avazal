import { Cause, Chunk, HashMap, Logger, ParseResult, Predicate } from "effect";

export const REDACTED_KEYS: ReadonlySet<string> = new Set([
  "accessToken",
  "apiKey",
  "attendees",
  "authorization",
  "body",
  "content",
  "cookie",
  "description",
  "displayName",
  "email",
  "from",
  "fromAddress",
  "headers",
  "html",
  "instructions",
  "last-event-id",
  "name",
  "organizer",
  "password",
  "payload",
  "preferences",
  "recipient",
  "refreshToken",
  "secret",
  "snippet",
  "subject",
  "summary",
  "text",
  "title",
  "to",
  "token",
  "topic",
  "x-api-key",
  "x-envoy-external-address",
  "x-forwarded-for",
  "x-real-ip",
]);

const REDACTED = "[redacted]";

const RELATIVE_BASE = "http://relative.invalid";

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

const fieldName = (key: string) => key.slice(key.lastIndexOf(".") + 1);

export const redactAttribute = (key: string, value: unknown): unknown => {
  if (REDACTED_KEYS.has(fieldName(key)) || key === "url.query") {
    return REDACTED;
  }
  return key === "url.full" && Predicate.isString(value)
    ? redactUrl(value)
    : value;
};

const redactAnnotations = (
  annotations: HashMap.HashMap<string, unknown>
): HashMap.HashMap<string, unknown> =>
  HashMap.map(annotations, (value, key) => redactAttribute(key, value));

const MAX_PARSE_ISSUES = 3;
const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

const pathSegment = (key: PropertyKey) =>
  Predicate.isNumber(key) || (Predicate.isString(key) && PLAIN_KEY.test(key))
    ? String(key)
    : "*";

const parseIssues = (error: ParseResult.ParseError) =>
  ParseResult.ArrayFormatter.formatErrorSync(error)
    .slice(0, MAX_PARSE_ISSUES)
    .map(({ _tag, path }) => `${_tag}@${path.map(pathSegment).join(".")}`)
    .join(" ");

const labelError = (error: unknown): string => {
  if (ParseResult.isParseError(error)) {
    return `ParseError(${parseIssues(error)})`;
  }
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

export const redactingForExport = <O>(logger: Logger.Logger<unknown, O>) =>
  Logger.make<unknown, O>((options) =>
    logger.log({
      ...options,
      annotations: Cause.isEmpty(options.cause)
        ? redactAnnotations(options.annotations)
        : HashMap.set(
            redactAnnotations(options.annotations),
            "cause",
            summarizeCause(options.cause)
          ),
      cause: Cause.empty,
    })
  );

export const RedactedLoggerLive = Logger.replace(
  Logger.defaultLogger,
  redacting(Logger.defaultLogger)
);
